import * as THREE from 'three/webgpu';
import { createImperialBianliangWorld, BIANLIANG_SPEC } from './song-imperial-bianliang.js';
import { createBianliangSkySystem } from './bianliang-realism-kit.js';
import { updateGlobalWind, createWindGustRibbons, createCompactRainSystem } from './wind-field.js';
import { Simulation } from './simulation.js';
import { createHero, updateHero } from './hero.js';
import { FlightEffects } from './effects.js';
import { BianliangAudioSystem } from './bianliang-audio.js';
import { createBianliangUIKit } from './bianliang-ui-kit.js';
import { createXianxiaTouringController } from './xianxia-touring-modes.js';
import { BianliangTimeSystem } from './bianliang-time-system.js';
import { createSongInteriorGuide } from './song-interior-guide.js';
import { createEventScope } from './lifecycle.js';
import { updateSkinnedShowcaseActors } from './instanced-morph-pipeline.js';
import {
  createSongWebGPURenderer,
  createSongRenderPipeline,
  bakeSkyPMREM,
  mountWebGPUBadge,
  registerActiveWebGPUContext,
  precompileSceneMaterialsAsync,
} from './tsl/webgpu-core.js';

const params = new URLSearchParams(location.search);
const isPreview = params.get('preview') === '1';
const isEmbedded = window.self !== window.top;
const events = createEventScope();

const bootEl = document.getElementById('bl-boot');
const bootFillEl = document.getElementById('bl-boot-fill');
const bootPctEl = document.getElementById('bl-boot-pct');
const bootStageEl = document.getElementById('bl-boot-stage');

function setBootProgress(pct, label) {
  if (!bootEl) return;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  bootEl.setAttribute('aria-valuenow', String(clamped));
  if (bootFillEl) bootFillEl.style.width = `${clamped}%`;
  if (bootPctEl) bootPctEl.textContent = `${clamped}%`;
  if (bootStageEl && label) bootStageEl.textContent = label;
}

function nextPaint() {
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

// ---------------------------------------------------------------------------
// 1. 样式与轻量雅致北宋皇都 HUD + 入京开场电影级帷幕（无鼠标锁定冲突！）
// ---------------------------------------------------------------------------
const styleEl = document.createElement('style');
styleEl.textContent = `
  canvas.bianliang-canvas {
    position: fixed; inset: 0; width: 100%; height: 100%; display: block;
    cursor: default;
  }
  .bl-hud {
    position: fixed; inset: 0; pointer-events: none; z-index: 20;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 16px 20px;
    transition: opacity 0.55s ease;
  }
  .bl-hud.is-hidden-intro { opacity: 0; }
  .bl-hud.is-hidden-intro * { pointer-events: none !important; }
  .bl-top {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
  }
  .bl-title-card {
    pointer-events: auto;
    background: linear-gradient(135deg, rgba(32, 24, 20, 0.82), rgba(52, 34, 24, 0.72));
    border: 1px solid rgba(226, 184, 92, 0.58);
    border-radius: 10px;
    padding: 10px 16px;
    color: #f6ead2;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    backdrop-filter: blur(8px);
  }
  .bl-title-card h1 {
    font-size: 20px; letter-spacing: 3px; color: #f6d57a; font-weight: 700;
  }
  .bl-title-card p {
    font-size: 12px; color: rgba(246, 234, 210, 0.85); margin-top: 3px; letter-spacing: 1px;
  }
  .bl-actions {
    display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; pointer-events: auto;
  }
  .bl-btn {
    background: rgba(28, 26, 23, 0.76);
    color: #f2e5cb;
    border: 1px solid rgba(224, 186, 102, 0.48);
    border-radius: 8px;
    padding: 7px 12px;
    font-size: 13px;
    font-family: inherit;
    cursor: pointer;
    backdrop-filter: blur(6px);
    transition: all 0.16s ease;
  }
  .bl-btn:hover {
    background: rgba(138, 44, 32, 0.88);
    border-color: #f4d06f;
    color: #fff8e6;
  }
  .bl-btn-primary {
    background: linear-gradient(135deg, #8e2c22, #b8422a);
    border-color: #f2c968;
    color: #fff6dc;
    font-weight: 600;
  }
  .bl-btn.is-active {
    background: linear-gradient(135deg, rgba(46, 114, 92, 0.92), rgba(34, 86, 70, 0.92));
    border-color: #9be8cf;
    color: #ecfff8;
    font-weight: 600;
  }
  .bl-bottom {
    display: flex; flex-direction: column; align-items: center; gap: 8px;
  }
  .bl-toast {
    background: rgba(26, 22, 18, 0.86);
    border: 1px solid rgba(232, 188, 86, 0.65);
    color: #fae6b2;
    padding: 8px 18px;
    border-radius: 999px;
    font-size: 14px;
    letter-spacing: 1px;
    opacity: 0;
    transform: translateY(8px);
    transition: opacity 0.25s ease, transform 0.25s ease;
  }
  .bl-toast.show { opacity: 1; transform: translateY(0); }
  .bl-hint-bar {
    pointer-events: auto;
    background: rgba(22, 20, 18, 0.72);
    border: 1px solid rgba(216, 178, 96, 0.35);
    color: rgba(244, 234, 212, 0.9);
    border-radius: 999px;
    padding: 6px 16px;
    font-size: 12px;
    letter-spacing: 0.6px;
    backdrop-filter: blur(6px);
  }
  /* 入京开场电影运镜覆盖层 */
  .bl-cinematic {
    position: fixed; inset: 0; z-index: 30; pointer-events: none;
    display: flex; flex-direction: column; justify-content: space-between; align-items: center;
    opacity: 0; transition: opacity 0.75s ease;
  }
  .bl-cinematic.active { opacity: 1; }
  .bl-letterbox {
    width: 100%; height: 52px;
    background: linear-gradient(180deg, rgba(16, 11, 8, 0.86), rgba(16, 11, 8, 0.42));
  }
  .bl-letterbox.bottom {
    background: linear-gradient(0deg, rgba(16, 11, 8, 0.86), rgba(16, 11, 8, 0.42));
    display: flex; align-items: center; justify-content: flex-end; padding: 0 24px;
  }
  .bl-cinematic-center {
    text-align: center; padding: 18px 34px;
    background: radial-gradient(ellipse at center, rgba(24, 15, 11, 0.56) 0%, rgba(24, 15, 11, 0.0) 76%);
    transform: translateY(-6px);
    transition: opacity 0.8s ease, transform 0.8s ease;
  }
  .bl-cinematic-kicker {
    font-size: 13px; letter-spacing: 0.38em; color: rgba(248, 224, 166, 0.92);
    text-shadow: 0 2px 10px rgba(0, 0, 0, 0.65); margin-bottom: 8px;
  }
  .bl-cinematic-title {
    font-size: clamp(36px, 5.6vw, 60px); letter-spacing: 0.22em; color: #fce192;
    font-weight: 700; text-shadow: 0 4px 24px rgba(0, 0, 0, 0.72), 0 0 18px rgba(196, 128, 36, 0.45);
  }
  .bl-cinematic-sub {
    margin-top: 10px; font-size: 15px; letter-spacing: 0.24em; color: rgba(252, 242, 218, 0.92);
    text-shadow: 0 2px 12px rgba(0, 0, 0, 0.7);
  }
  .bl-skip-btn {
    pointer-events: auto;
    background: rgba(34, 24, 18, 0.82); color: #f7e4b6;
    border: 1px solid rgba(232, 192, 102, 0.58); border-radius: 999px;
    padding: 6px 16px; font-size: 12.5px; letter-spacing: 1px; font-family: inherit;
    cursor: pointer; transition: all 0.16s ease;
  }
  .bl-skip-btn:hover { background: rgba(142, 44, 32, 0.92); border-color: #ffe08a; color: #fff8e6; }
  .bl-pause-overlay {
    position: fixed; inset: 0; z-index: 40;
    background: rgba(16, 14, 12, 0.56);
    backdrop-filter: blur(6px);
    display: none; align-items: center; justify-content: center;
  }
  .bl-pause-overlay.open { display: flex; }
  .bl-pause-card {
    width: min(380px, 92vw);
    background: linear-gradient(180deg, #efe4cc, #e3d3b1);
    border: 2px solid #9b7338;
    border-radius: 14px;
    padding: 22px 22px;
    color: #2b2118;
    box-shadow: 0 20px 48px rgba(0, 0, 0, 0.45);
    display: flex; flex-direction: column; gap: 9px;
    max-height: 90vh; overflow-y: auto;
  }
  .bl-pause-card h2 {
    text-align: center; font-size: 24px; letter-spacing: 6px; color: #7a241a;
  }
  .bl-pause-sub {
    text-align: center; font-size: 12px; color: #5e4b35; margin-bottom: 4px;
  }
  .bl-pause-btn {
    width: 100%; padding: 9px 14px; border-radius: 8px;
    border: 1px solid rgba(118, 86, 42, 0.36);
    background: rgba(255, 250, 238, 0.78);
    color: #2b2118; font-size: 13.5px; font-family: inherit;
    cursor: pointer; text-align: left; display: flex; justify-content: space-between; align-items: center;
  }
  .bl-pause-btn:hover { background: #fff9ec; border-color: #9e2f24; }
  .bl-pause-btn.primary {
    background: #8a2b20; color: #fff4da; border-color: #c8963c; justify-content: center; font-weight: 700;
  }
  .bl-portal-banner {
    pointer-events: auto;
    background: linear-gradient(135deg, rgba(132, 38, 24, 0.92), rgba(182, 114, 34, 0.88));
    border: 1.5px solid #ffe08a;
    color: #fff7e2;
    padding: 9px 18px;
    border-radius: 999px;
    font-size: 14px;
    cursor: pointer;
    display: none;
    box-shadow: 0 0 22px rgba(255, 198, 72, 0.45);
  }
  .bl-portal-banner.show { display: inline-flex; align-items: center; gap: 8px; }
`;
document.head.appendChild(styleEl);

// ---------------------------------------------------------------------------
// 2. 五时辰与五天象方案 + 跟随相机像素对齐阴影系统（彻底根除墙面/屋檐/路面锯齿黑三角！）
// ---------------------------------------------------------------------------
const TIME_PRESETS = [
  { name: '辰巳晴翠', sky: 0x9fc2cc, skyTop: 0x4b87ad, skyHorizon: 0xcbe0e3, cloudTint: 0xfbf9f3, cloudOpacity: 0.56, fog: 0xb6d0d4, fogDensity: 0.00044, sunColor: 0xfff0d4, sunInt: 2.25, hemiInt: 0.88, sunPos: [860, 1180, 740], night: 0.0, exposure: 1.08 },
  { name: '正阳盛景', sky: 0x8ab8d0, skyTop: 0x3b7fb4, skyHorizon: 0xbfd9e8, cloudTint: 0xffffff, cloudOpacity: 0.52, fog: 0xaec8d6, fogDensity: 0.00038, sunColor: 0xfff8ea, sunInt: 2.45, hemiInt: 0.92, sunPos: [360, 1420, 440], night: 0.0, exposure: 1.10 },
  { name: '落霞金辉', sky: 0xd89368, skyTop: 0x454f7a, skyHorizon: 0xe69766, cloudTint: 0xffc694, cloudOpacity: 0.62, fog: 0xd8a27c, fogDensity: 0.00054, sunColor: 0xffa65c, sunInt: 2.10, hemiInt: 0.68, sunPos: [-1100, 420, 620], night: 0.45, exposure: 1.06 },
  { name: '东京夜市', sky: 0x101927, skyTop: 0x070d1a, skyHorizon: 0x162236, cloudTint: 0x26354d, cloudOpacity: 0.30, fog: 0x141e2e, fogDensity: 0.00068, sunColor: 0x8db0dc, sunInt: 0.85, hemiInt: 0.56, sunPos: [-640, 880, -520], night: 1.0, exposure: 1.08 },
  { name: '破晓晨曦', sky: 0xc2b2b8, skyTop: 0x5c7192, skyHorizon: 0xe2c3b4, cloudTint: 0xffe4d0, cloudOpacity: 0.58, fog: 0xd2c4c0, fogDensity: 0.00056, sunColor: 0xffcf9e, sunInt: 1.75, hemiInt: 0.74, sunPos: [1120, 400, -520], night: 0.25, exposure: 1.06 },
];
const WEATHER_PRESETS = [
  { name: '晴空微风', fogMul: 1.0, wind: 0.22, rain: 0.0, sunMul: 1.0, windTag: '2级风' },
  { name: '长风万里', fogMul: 1.05, wind: 0.88, rain: 0.0, sunMul: 0.96, windTag: '6级长风' },
  { name: '烟岚微雾', fogMul: 1.65, wind: 0.28, rain: 0.0, sunMul: 0.86, windTag: '3级和风' },
  { name: '汴京烟雨', fogMul: 1.95, wind: 0.62, rain: 0.56, sunMul: 0.68, windTag: '4级清风' },
  { name: '狂风骤雨', fogMul: 2.35, wind: 1.14, rain: 1.0, sunMul: 0.48, windTag: '8级狂风' },
];

async function initBianliangRealm() {
  let realmDisposed = false;
  let inFlightWarmup = null;
  let disposeGpuTimer = null;
  let rafId = 0;
  let activeRenderer = null;
  let activePipeline = null;
  let activeScene = null;
  let activeUiKit = null;
  let activeInteriorGuide = null;
  let envRT = null;

  const finishGpuDispose = () => {
    if (disposeGpuTimer) { clearTimeout(disposeGpuTimer); disposeGpuTimer = null; }
    try {
      if (envRT) { envRT.dispose(); envRT = null; }
      if (activeScene) {
        activeScene.environment = null;
        const seenGeos = new Set();
        const seenMats = new Set();
        const seenTexs = new Set();
        activeScene.traverse(obj => {
          if (obj.geometry && !seenGeos.has(obj.geometry)) {
            seenGeos.add(obj.geometry);
            obj.geometry.dispose?.();
          }
          const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let i = 0; i < ms.length; i++) {
            const m = ms[i];
            if (!m || seenMats.has(m)) continue;
            seenMats.add(m);
            for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap']) {
              if (m[k] && !seenTexs.has(m[k])) {
                seenTexs.add(m[k]);
                m[k].dispose?.();
              }
            }
            m.dispose?.();
          }
        });
        activeScene.clear();
        activeScene = null;
      }
    } catch {}
    if (activePipeline) {
      const p = activePipeline;
      activePipeline = null;
      try { p.dispose?.(); } catch {}
    }
    if (activeRenderer) {
      const r = activeRenderer;
      activeRenderer = null;
      try { r.dispose?.(); } catch {}
    }
  };

  const disposeRealmSync = ({ deferRenderer = true } = {}) => {
    if (realmDisposed) {
      if (!deferRenderer && !inFlightWarmup) finishGpuDispose();
      return;
    }
    realmDisposed = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    try { activeRenderer?.setAnimationLoop?.(null); } catch {}
    try {
      events.dispose();
      activeUiKit?.dispose?.();
      activeInteriorGuide?.dispose?.();
    } catch {}
    if (typeof window !== 'undefined' && window.__bianliang) {
      window.__bianliang = null;
    }
    // 待在途管线预热与上一帧 WebGPU 命令队列提交完成后再释放 Scene/RenderTarget/Device，杜绝 Destroyed ShadowDepthTexture 与预热资源销毁竞态！
    const scheduleGpuDispose = () => {
      if (deferRenderer) {
        if (disposeGpuTimer) clearTimeout(disposeGpuTimer);
        disposeGpuTimer = setTimeout(finishGpuDispose, 32);
      } else {
        finishGpuDispose();
      }
    };
    if (inFlightWarmup) {
      inFlightWarmup.finally(scheduleGpuDispose);
    } else {
      scheduleGpuDispose();
    }
  };
  if (typeof window !== 'undefined') {
    window.__disposeBianliangRealm = disposeRealmSync;
  }
  addEventListener('pagehide', () => disposeRealmSync({ deferRenderer: true }), { once: true });
  addEventListener('message', e => {
    if (e?.data?.type === 'dispose-bianliang-realm') disposeRealmSync({ deferRenderer: true });
  }, { signal: events.signal });

  const appEl = document.getElementById('bianliang-app') || document.body;
  if (isPreview && bootEl) {
    bootEl.style.display = 'none';
  } else {
    setBootProgress(20, '展卷入京 · 正在铺陈三重城郭、紫禁皇城与潘杨御湖…');
    await nextPaint();
    if (realmDisposed) return;
  }

  const { renderer, backendLabel, gpu } = await createSongWebGPURenderer({
    antialias: true,
    powerPreference: 'high-performance',
    maxPixelRatio: isPreview ? 1.5 : 1.25,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.08,
    shadowMapEnabled: true,
    shadowMapType: THREE.PCFShadowMap,
  });
  activeRenderer = renderer;
  if (realmDisposed) {
    finishGpuDispose();
    return;
  }
  renderer.domElement.className = 'bianliang-canvas';
  if (renderer.info && 'autoReset' in renderer.info) renderer.info.autoReset = false;
  appEl.appendChild(renderer.domElement);
  if (!isPreview) mountWebGPUBadge(backendLabel, appEl);

  const scene = new THREE.Scene();
  activeScene = scene;
  const camera = new THREE.PerspectiveCamera(62, innerWidth / Math.max(1, innerHeight), isPreview ? 18 : 0.22, 6800);
  if (!isPreview) registerActiveWebGPUContext(renderer, scene, camera);
  const pipeline = createSongRenderPipeline(renderer, scene, camera, {
    bloomStrength: 0.20,
    bloomRadius: 0.42,
    bloomThreshold: 0.88,
    enabled: false,
  });
  activePipeline = pipeline;
  const skySystem = createBianliangSkySystem(scene);
  const windRibbons = createWindGustRibbons(scene);
  const rainSystem = createCompactRainSystem(scene);

  // 温润天光与暖石地反光，杜绝阴面城墙与屋檐死黑！
  const hemiLight = new THREE.HemisphereLight(0xdceeff, 0x847a66, 0.88);
  scene.add(hemiLight);

  const SHADOW_HALF = isPreview ? 1150 : 96;
  const SHADOW_MAP_SIZE = isPreview ? 2048 : 1024;
  const SHADOW_TEXEL = (SHADOW_HALF * 2) / SHADOW_MAP_SIZE;
  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
  sunLight.position.set(860, 1180, 740);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sunLight.shadow.radius = isPreview ? 1.5 : 2.2;
  sunLight.shadow.camera.left = -SHADOW_HALF;
  sunLight.shadow.camera.right = SHADOW_HALF;
  sunLight.shadow.camera.top = SHADOW_HALF;
  sunLight.shadow.camera.bottom = -SHADOW_HALF;
  sunLight.shadow.camera.near = isPreview ? 80 : 20;
  sunLight.shadow.camera.far = isPreview ? 4200 : 760;
  sunLight.shadow.normalBias = isPreview ? 0.35 : 0.065;
  sunLight.shadow.bias = isPreview ? -0.00025 : -0.00010;
  sunLight.shadow.camera.updateProjectionMatrix();
  if (!isPreview) {
    // 静态古建阴影按位移/低频增量重绘，削减 80% WebGPU 阴影通道 GPU 开销！
    sunLight.shadow.autoUpdate = false;
    sunLight.shadow.needsUpdate = true;
  }
  scene.add(sunLight, sunLight.target);

  const sunDir = new THREE.Vector3(860, 1180, 740).normalize();
  const lastShadowSunDir = new THREE.Vector3(NaN, NaN, NaN);
  const worldUp = new THREE.Vector3(0, 1, 0);
  const lightRight = new THREE.Vector3();
  const lightUp = new THREE.Vector3();
  const shadowFocus = new THREE.Vector3();
  let lastShadowFx = Infinity;
  let lastShadowFz = Infinity;
  let shadowFrameTick = 0;

  function refreshSunBasis(posArr) {
    sunDir.set(posArr[0], posArr[1], posArr[2]).normalize();
    lightRight.crossVectors(worldUp, sunDir);
    if (lightRight.lengthSq() < 1e-4) lightRight.set(1, 0, 0);
    lightRight.normalize();
    lightUp.crossVectors(lightRight, sunDir).normalize();
    if (!isPreview && (!Number.isFinite(lastShadowSunDir.x) || sunDir.dot(lastShadowSunDir) < 0.999992)) {
      lastShadowSunDir.copy(sunDir);
      sunLight.shadow.needsUpdate = true;
    }
  }

  function updateFollowingSunShadow(fx, fy, fz, force = false, speed = 0) {
    if (isPreview) return;
    // 光空间纹素网格对齐（Texel Snapping），移动飞行时阴影丝滑无抖动且高速疾飞自动降频重绘！
    shadowFocus.set(fx, Math.min(fy, 40), fz);
    const lx = shadowFocus.dot(lightRight);
    const ly = shadowFocus.dot(lightUp);
    shadowFocus.addScaledVector(lightRight, Math.round(lx / SHADOW_TEXEL) * SHADOW_TEXEL - lx);
    shadowFocus.addScaledVector(lightUp, Math.round(ly / SHADOW_TEXEL) * SHADOW_TEXEL - ly);
    shadowFrameTick++;
    const movedSq = (shadowFocus.x - lastShadowFx) ** 2 + (shadowFocus.z - lastShadowFz) ** 2;
    const isFastBoost = speed > 34;
    const shadowInterval = isFastBoost ? 6 : 3;
    const bigJump = movedSq >= 900.0;
    const needsMoveRefresh = movedSq >= 4.0 && (shadowFrameTick % shadowInterval === 1);
    if (force || bigJump || needsMoveRefresh || (movedSq > 0.04 && (shadowFrameTick % 6 === 1)) || (shadowFrameTick % 45 === 1)) {
      lastShadowFx = shadowFocus.x;
      lastShadowFz = shadowFocus.z;
      sunLight.target.position.copy(shadowFocus);
      sunLight.position.copy(shadowFocus).addScaledVector(sunDir, 440);
      sunLight.target.updateMatrixWorld();
      sunLight.shadow.needsUpdate = true;
    }
  }

  if (!isPreview) {
    setBootProgress(48, '引水入汴 · 正在修筑弯曲汴河、铁塔湖与百官禁军防务…');
    await nextPaint();
    if (realmDisposed) return;
  }

  // 构建完整 2.8km×2.8km（7.84 km²）+ 1:1 故宫级 760m×620m 紫禁皇城京都汴梁超级大都！
  const world = createImperialBianliangWorld(scene, { previewMode: isPreview });

  if (!isPreview) {
    setBootProgress(82, '云开日出 · 正在预热东京盛景与水光天色…');
    await nextPaint();
    if (realmDisposed) return;
  }

  const timeSystem = new BianliangTimeSystem({ startDay: 1, startHour: 8.5, realSecondsPerGameHour: 40, timeScale: 1.0 });
  let weatherIndex = 0;
  let qualityIdx = (gpu?.isIntegrated || gpu?.isSoftware) ? 1 : 0;
  let lastEnvHour = -99;
  let lastClockHudText = '';
  let atmoSyncAccum = 0;

  // WebGPU P0 性能铁律：scene.background 与 scene.fog 必须仅创建一次并原地修改，严禁每帧 new THREE.FogExp2() 触发全城 WGSL 管线重建！
  scene.background = new THREE.Color(0x9fc2cc);
  scene.fog = new THREE.FogExp2(0xb6d0d4, 0.00018);

  function applyAtmosphere(immediateWind = false, forceEnvBake = false) {
    const tp = timeSystem.sampleAtmosphere();
    const wp = WEATHER_PRESETS[weatherIndex];
    scene.background.setHex(tp.sky);
    scene.fog.color.setHex(tp.fog);
    scene.fog.density = tp.fogDensity * wp.fogMul;
    sunLight.color.setHex(tp.sunColor);
    sunLight.intensity = tp.sunInt * wp.sunMul;
    refreshSunBasis(tp.sunPos);
    if (isPreview) {
      sunLight.position.set(...tp.sunPos);
      sunLight.target.position.set(0, 0, 0);
      sunLight.target.updateMatrixWorld();
    }
    hemiLight.intensity = tp.hemiInt * (0.88 + 0.12 * wp.sunMul);
    renderer.toneMappingExposure = tp.exposure;
    if (immediateWind) {
      updateGlobalWind(0, { targetStrength: wp.wind, rainIntensity: wp.rain, immediate: true });
    }
    skySystem.applyPreset({
      skyTop: tp.skyTop,
      skyHorizon: tp.skyHorizon,
      sunColor: tp.sunColor,
      sunPos: tp.sunPos,
      night: tp.night,
      cloudTint: wp.rain > 0.3 ? 0x8ea0aa : tp.cloudTint,
      cloudOpacity: Math.min(0.86, tp.cloudOpacity * (weatherIndex === 0 ? 1.0 : 1.28)),
    });
    const allowNightBloom = !isPreview && !gpu?.isIntegrated && !gpu?.isSoftware && qualityIdx === 0;
    pipeline.setEnabled(Boolean(allowNightBloom && tp.night >= 0.25));
    pipeline.setBloom({
      strength: 0.16 + tp.night * 0.42,
      radius: 0.40 + tp.night * 0.14,
      threshold: tp.night > 0.5 ? 0.72 : 0.90,
    });
    const hourDiff = Math.min(
      Math.abs(timeSystem.hour - lastEnvHour),
      24 - Math.abs(timeSystem.hour - lastEnvHour),
    );
    if (forceEnvBake || lastEnvHour < 0 || hourDiff >= 2.5) {
      const nextEnv = bakeSkyPMREM(renderer, skySystem.material);
      if (nextEnv) {
        if (envRT) envRT.dispose();
        envRT = nextEnv;
        scene.environment = envRT.texture;
        lastEnvHour = timeSystem.hour;
      }
    }
    scene.environmentIntensity = (0.50 - tp.night * 0.20) * (0.85 + 0.15 * wp.sunMul);
    world.syncAtmosphere?.({
      skyTop: tp.skyTop,
      skyHorizon: tp.skyHorizon,
      sunColor: tp.sunColor,
      sunPos: tp.sunPos,
      fogColor: tp.fog,
      fogDensity: tp.fogDensity * wp.fogMul,
      night: tp.night,
    });
  }
  applyAtmosphere(true, true);
  world.update(0, 0, timeSystem.getSnapshot().nightFactor, null, timeSystem.getSnapshot());

  // ---------------------------------------------------------------------------
  // 3. 航拍 4 视图实测模式 (?preview=1)
  // ---------------------------------------------------------------------------
  if (isPreview) {
    const w = Math.max(1280, window.innerWidth || 1280);
    const h = Math.max(900, window.innerHeight || 900);
    renderer.setSize(w, h, false);
    const halfW = Math.floor(w / 2);
    const halfH = Math.floor(h / 2);
    const initSnap = timeSystem.getSnapshot();
    world.update(0.016, 1.5, initSnap.nightFactor, null, initSnap);
    const views = [
      { vx: 0, vy: halfH, pos: [0, 3250, 95], target: [0, 8, 0], fov: 48 },
      { vx: halfW, vy: halfH, pos: [0, 520, 1780], target: [0, 24, -120], fov: 46 },
      { vx: 0, vy: 0, pos: [1480, 680, 1280], target: [-40, 20, -40], fov: 46 },
      { vx: halfW, vy: 0, pos: [490, 265, 480], target: [0, 26, -125], fov: 46 },
    ];
    renderer.setScissorTest(true);
    renderer.clear();
    for (const v of views) {
      camera.fov = v.fov;
      camera.aspect = halfW / halfH;
      camera.updateProjectionMatrix();
      camera.position.set(...v.pos);
      camera.lookAt(...v.target);
      skySystem.cloudGroup.visible = v.pos[1] < 1500;
      skySystem.update(0, 1.5, camera.position);
      renderer.setViewport(v.vx, v.vy, halfW, halfH);
      renderer.setScissor(v.vx, v.vy, halfW, halfH);
      renderer.render(scene, camera);
    }
    renderer.setScissorTest(false);
    window.__bianliangPreview = { stats: world.stats };
    return;
  }

  // -------------------------------------------------------------------------
  // 4. 完整独立皇都御剑玩法（3A李逍遥 + 入京开场动画 + 零鼠标锁定冲突 + 昼夜夜市！）
  // -------------------------------------------------------------------------
  const sim = new Simulation(world.colliders);
  sim.setOverdriveUnlocked(true);
  sim.state.player.position = [...BIANLIANG_SPEC.startPosition];
  sim.state.player.yaw = BIANLIANG_SPEC.startYaw;
  sim.state.player.pitch = -0.06;

  const heroPlayer = createHero();
  scene.add(heroPlayer);

  // 御剑气流丝带、速度/高度自适应护体罡气罩、破空气浪环与贴水破浪 V-Wake 飞沫特效（与千里江山原生一致！）
  const effects = new FlightEffects(scene, world.groundAt);

  // HUD DOM 构建
  const hudEl = document.createElement('div');
  hudEl.className = 'bl-hud is-hidden-intro';
  hudEl.innerHTML = `
    <div class="bl-top">
      <div class="bl-title-card">
        <h1>京都汴梁 · 东京开封府</h1>
        <p id="bl-loc-sub">十里御街 · 宣德门五凤楼 · 紫禁皇城 · 樊楼 · 汴河虹桥</p>
      </div>
      <div class="bl-actions">
        <button class="bl-btn" id="bl-map-btn" title="按 Tab 展开宋刻《东京城坊舆图》与风物图鉴（点击即直飞！）">舆图 (Tab)</button>
        <button class="bl-btn" id="bl-halls-btn" title="按 I 打开「可步入精装殿宇」清单（一键直抵敞开正门并落地漫步，可开关光环与名签）">入殿 (I)</button>
        <button class="bl-btn" id="bl-walk-btn" title="按 F 切换「收剑入市·落地漫步（遇水自动踏水凌波！）」">漫步：<span>御剑</span></button>
        <button class="bl-btn" id="bl-carriage-btn" title="按 C 登乘北宋彩棚马车「坐车巡汴（默认车厢内坐乘视角，按 V 切车外/车内，空格自动巡城！）」">乘车 (C)</button>
        <button class="bl-btn" id="bl-boat-btn" title="按 B 召唤宋式青篷仙舟「泛舟汴河/金明池」">泛舟 (B)</button>
        <button class="bl-btn" id="bl-photo-btn" title="按 O 进入画卷取景拍照模式（滤镜/焦距/存图）">取景 (O)</button>
        <button class="bl-btn" id="bl-audio-btn" title="按 M 开启/静音东京汴梁实时空间声景">音效：<span>开</span></button>
        <button class="bl-btn" id="bl-speed-btn" title="调节御剑速度倍率（0.6× / 1.0× / 1.3×）">倍速：<span>1.0×</span></button>
        <button class="bl-btn" id="bl-quality-btn" title="切换流畅/高画质档位">画质：<span>高</span></button>
        <button class="bl-btn" id="bl-cam-btn" title="按 V 切换视角">视角：<span>跟随</span></button>
        <button class="bl-btn" id="bl-time-btn" title="按 N 跳转下一个十二时辰（破晓/辰巳/正阳/落霞/东京夜市，全城人车按时辰编排！）">时辰：<span>第1日·辰时正 08:30</span></button>
        <button class="bl-btn" id="bl-clock-btn" title="按 K 切换十二时辰时间流速（常速流转 / 疾流 4× / 定格）">流转：<span>流转</span></button>
        <button class="bl-btn" id="bl-weather-btn" title="按 T 切换风雨天象（植物/帆船/炊烟/水流实时响应！）">天象：<span>晴空微风 · 2级</span></button>
        <button class="bl-btn" id="bl-teleport-btn" title="按 G 呼出九天璇玑跨界传送阵（原路返卷 / 直飞主世界各大城池或潜龙秘境）">传送阵 (G)</button>
        <button class="bl-btn bl-btn-primary" id="bl-return-btn">返回千里江山</button>
        <button class="bl-btn" id="bl-pause-btn">暂停 (Esc)</button>
      </div>
    </div>
    <div class="bl-bottom">
      <button class="bl-portal-banner" id="bl-portal-banner">☯ 已入宣德门返卷太极金阵 · 按 G 选城传送 / 点击返回千里江山</button>
      <div class="bl-toast" id="bl-toast"></div>
      <div class="bl-hint-bar">鼠标拖拽视角 · W/S 前退 · A/D 转向 · Shift 破空/疾步 · 空格 上升/跳跃/巡航 · Q 下降 · F 漫步/御剑 · C 坐马车 · B 泛舟 · V 切视角 · Tab 舆图 · N 夜市</div>
    </div>
  `;
  appEl.appendChild(hudEl);

  // 3D 入京开场电影运镜覆层
  const cinematicEl = document.createElement('div');
  cinematicEl.className = 'bl-cinematic';
  cinematicEl.innerHTML = `
    <div class="bl-letterbox top"></div>
    <div class="bl-cinematic-center" id="bl-cinematic-center">
      <div class="bl-cinematic-kicker">北宋大都 · 东京开封府</div>
      <div class="bl-cinematic-title">京都汴梁</div>
      <div class="bl-cinematic-sub">十里御街映红墙 · 汴水虹桥连铁塔</div>
    </div>
    <div class="bl-letterbox bottom">
      <button type="button" class="bl-skip-btn" id="bl-skip-intro-btn">跳过开场 (Space)</button>
    </div>
  `;
  appEl.appendChild(cinematicEl);

  const pauseEl = document.createElement('div');
  pauseEl.className = 'bl-pause-overlay';
  pauseEl.innerHTML = `
    <div class="bl-pause-card">
      <h2>东京歇剑</h2>
      <p class="bl-pause-sub">京都汴梁 · 三重城郭独立皇都</p>
      <button class="bl-pause-btn primary" id="bl-resume-btn">继续御剑游览</button>
      <button class="bl-pause-btn" id="bl-open-halls">可步入精装殿宇 · 直抵敞门步入 <small>樊楼正殿 / 开封府包公正堂 / 教坊司 (I 键)</small></button>
      <button class="bl-pause-btn" id="bl-jump-fourrivers">九天俯瞰 · 四河贯都全城水网 <small>汴河 / 蔡河 / 金水河 / 五丈河</small></button>
      <button class="bl-pause-btn" id="bl-jump-market">低空穿行 · 州桥夜市与十里御街御廊 <small>桃李垂柳 / 莲荷御沟 / 行人车马</small></button>
      <button class="bl-pause-btn" id="bl-jump-commercial-street">直飞商业长街 · 州桥东市十里繁华商街 <small>临街酒楼店铺 / 彩灯长廊 / 古戏台水巷</small></button>
      <button class="bl-pause-btn" id="bl-jump-procession">直飞御街 · 偶遇「官家与皇后圣驾出巡」 <small>大驾卤簿 / 八抬玉辇 / 六抬凤辇过州桥</small></button>
      <button class="bl-pause-btn" id="bl-jump-washe">直飞商业街 · 瓦肆勾栏与青楼水巷 <small>桑家瓦子 / 翠红楼 / 小河流画舫</small></button>
      <button class="bl-pause-btn" id="bl-jump-rainbow">直飞经典《清明上河图》编木大虹桥 <small>桥面彩伞商摊 / 桥下倒桅大漕船</small></button>
      <button class="bl-pause-btn" id="bl-jump-palace">直飞北宋宫城 · 宣德门五门与大庆殿 <small>御前禁军仪仗 / 内金水河 / 宋宫</small></button>
      <button class="bl-pause-btn" id="bl-jump-daqing">近赏大庆殿 · 三层须弥座勾栏与三出陛 <small>青灰瓦翠绿脊 / 碾玉青绿斗拱</small></button>
      <button class="bl-pause-btn" id="bl-jump-genyue">直飞大内后苑 · 延福宫 · 复道与东北艮岳 <small>拱辰门 / 景龙门复道 / 灵鹿锦鸡</small></button>
      <button class="bl-pause-btn" id="bl-jump-fanlou">直飞东华门外樊楼与大相国寺 <small>竹木彩楼欢门 / 官宦富人区</small></button>
      <button class="bl-pause-btn" id="bl-jump-jiaofang">直飞内城「大宋教坊司」 <small>梨园正殿 / 霓裳露台歌舞 / 四部回廊</small></button>
      <button class="bl-pause-btn" id="bl-jump-ironlake">直飞东北开宝寺十三层琉璃铁塔 <small>天下第一塔 / 五丈河与铁塔荷湾</small></button>
      <button class="bl-pause-btn" id="bl-jump-jinming">直飞西郊金明池 · 皇家水军演武练兵 <small>自然曲湖 / 水心五殿 / 虎翼战船</small></button>
      <button class="bl-pause-btn" id="bl-jump-poor">直飞东南蔡河 · 繁塔与贫民茅舍区 <small>惠民河漕运 / 茅草农舍 / 柴垛菜园</small></button>
      <button class="bl-pause-btn" id="bl-jump-nanxun">直飞外城正南 · 南薰门瓮城与绿堤守军 <small>直门两重 / 护龙河桥 / 重兵把守</small></button>
      <button class="bl-pause-btn" id="bl-jump-night">切换「东京夜市」暮鼓闭门模式 <small>N 键（城门闭扉/火盆夜市璀璨）</small></button>
      <button class="bl-pause-btn" id="bl-replay-intro">重看入京御剑开场动画 <small>御街鸟瞰入画</small></button>
      <button class="bl-pause-btn" id="bl-pause-return">返回千里江山大画卷 <small>保留原位</small></button>
    </div>
  `;
  appEl.appendChild(pauseEl);

  const walkBtnEl = document.getElementById('bl-walk-btn');
  const walkLabelEl = document.querySelector('#bl-walk-btn span');
  const carriageBtnEl = document.getElementById('bl-carriage-btn');
  const boatBtnEl = document.getElementById('bl-boat-btn');
  const audioLabelEl = document.querySelector('#bl-audio-btn span');
  const speedLabelEl = document.querySelector('#bl-speed-btn span');
  const qualityLabelEl = document.querySelector('#bl-quality-btn span');
  const camLabelEl = document.querySelector('#bl-cam-btn span');
  const timeLabelEl = document.querySelector('#bl-time-btn span');
  const clockLabelEl = document.querySelector('#bl-clock-btn span');
  const weatherLabelEl = document.querySelector('#bl-weather-btn span');
  const locSubEl = document.getElementById('bl-loc-sub');
  const toastEl = document.getElementById('bl-toast');
  const portalBannerEl = document.getElementById('bl-portal-banner');
  const cinematicCenterEl = document.getElementById('bl-cinematic-center');

  // 实时空间程序化 WebAudio 声景系统（风啸/剑鸣/古刹钟声/市井丝竹/四河水声/金明池战鼓/步履声）
  const audio = new BianliangAudioSystem();
  function toggleAudioMute() {
    audio.unlock();
    const muted = audio.toggleMute();
    if (audioLabelEl) audioLabelEl.textContent = muted ? '静音' : '开';
    showToast(muted ? '东京声景 · 已静音 (M)' : '东京声景 · 已开启 (M)', 2.0);
  }

  // 御剑速度倍率（与千里江山原生一致：0.6× 悠游 / 1.0× 标准 / 1.3× 凌霄）
  const SPEED_SCALES = [
    { scale: 0.6, label: '0.6×', desc: '悠游慢赏' },
    { scale: 1.0, label: '1.0×', desc: '标准御剑' },
    { scale: 1.3, label: '1.3×', desc: '御风凌霄' },
  ];
  let speedScaleIdx = 1;
  function cycleSpeedScale() {
    speedScaleIdx = (speedScaleIdx + 1) % SPEED_SCALES.length;
    const sp = SPEED_SCALES[speedScaleIdx];
    sim.setSpeedScale(sp.scale);
    if (speedLabelEl) speedLabelEl.textContent = sp.label;
    showToast(`御剑倍速 · ${sp.label}（${sp.desc}）`, 2.0);
  }

  // 仙侠四态游览控制器：御剑飞行 / 落地漫步（遇水自动踏水凌波！）/ 彩棚马车坐乘巡汴 (C 键) / 泛舟游汴 (B 键)
  let preCarriageCamMode = 'follow';
  const touring = createXianxiaTouringController({
    scene,
    sim,
    heroPlayer,
    effects,
    surfaceYAt: (x, z) => (typeof world.surfaceYAt === 'function' ? world.surfaceYAt(x, z) : world.groundAt(x, z)),
    waterYAt: (x, z) => (typeof world.walkWaterYAt === 'function' ? world.walkWaterYAt(x, z) : (world.groundAt.isInPalaceCanal?.(x, z, 0) ? 3.68 : (world.groundAt.isInUrbanCreek?.(x, z, 0) ? 2.94 : 0.0))),
    isWaterAt: (x, z) => Boolean(world.groundAt.isWater(x, z, 0)),
    isWalkWaterAt: (x, z) => Boolean(typeof world.isWalkWaterAt === 'function' ? world.isWalkWaterAt(x, z) : world.groundAt.isWater(x, z, 0)),
    extraObstacleAt: world.isBlockedDynamic,
    resolveActorCollision: world.resolveHeroActorCollision,
    maxBounds: [-2720, 2720, -2720, 2720],
    onToast: (msg, sec) => showToast(msg, sec),
    onModeChange: info => {
      if (info?.mode === 'flight') {
        steerDrag.flightPitch = THREE.MathUtils.clamp(sim.state.player.pitch, PITCH_MIN, PITCH_MAX);
      }
      if (walkLabelEl) walkLabelEl.textContent = info.mode === 'walk' ? (info.waterWalking ? '踏水' : '漫步') : '御剑';
      walkBtnEl?.classList.toggle('is-active', info.mode === 'walk');
      carriageBtnEl?.classList.toggle('is-active', info.mode === 'carriage');
      if (carriageBtnEl) carriageBtnEl.textContent = info.mode === 'carriage' ? (info.carriageAutoCruise ? '巡城中 (C)' : '下车 (C)') : '乘车 (C)';
      boatBtnEl?.classList.toggle('is-active', info.mode === 'boat');
      if (boatBtnEl) boatBtnEl.textContent = info.mode === 'boat' ? (info.boatAutoCruise ? '自流中 (B)' : '收舟 (B)') : '泛舟 (B)';
      if (camLabelEl) camLabelEl.textContent = cameraModeName(cameraMode);
    },
    flightKeyHint: 'F',
  });
  function setWalkingMode(next, silent = false) { return touring.setMode(next ? 'walk' : 'flight', { silent }); }
  function toggleWalkingMode() { return touring.toggleWalk(); }
  function toggleBoatingMode() { return touring.toggleBoat(); }
  function toggleCarriageMode() {
    const entering = !touring.isCarriage;
    if (entering) {
      preCarriageCamMode = cameraMode;
      const ok = touring.setMode('carriage');
      if (ok) {
        orbit.active = false;
        endOrbitDrag();
        endSteerDrag();
        cameraMode = 'first'; // 上马车默认切入「车厢坐乘」沉浸视角（按 V 可随时切车后跟随/侧跟/航拍！）
        if (camLabelEl) camLabelEl.textContent = cameraModeName(cameraMode);
        snapCameraNow();
      }
      return ok;
    }
    const ok = touring.setMode('flight');
    if (ok) {
      cameraMode = preCarriageCamMode || 'follow';
      if (camLabelEl) camLabelEl.textContent = cameraModeName(cameraMode);
      snapCameraNow();
    }
    return ok;
  }

  const QUALITY_PRESETS = [
    { key: 'high', label: '高', pixelRatio: 1.25, shadows: true, shadowSize: 1024, bloom: 'night', far: 3600 },
    { key: 'medium', label: '流畅', pixelRatio: 1.0, shadows: true, shadowSize: 1024, bloom: false, far: 3100 },
    { key: 'low', label: '极速', pixelRatio: 0.85, shadows: false, shadowSize: 512, bloom: false, far: 2500 },
  ];
  function applyQuality(idx, notify = false) {
    qualityIdx = ((idx % QUALITY_PRESETS.length) + QUALITY_PRESETS.length) % QUALITY_PRESETS.length;
    const qp = QUALITY_PRESETS[qualityIdx];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qp.pixelRatio));
    renderer.shadowMap.enabled = qp.shadows;
    sunLight.castShadow = qp.shadows;
    if (qp.shadows) sunLight.shadow.needsUpdate = true;
    const nightNow = timeSystem.sampleAtmosphere().night;
    pipeline.setEnabled(Boolean(!isPreview && (qp.bloom === true || (qp.bloom === 'night' && nightNow >= 0.25))));
    if (qp.shadows && sunLight.shadow.mapSize.x !== qp.shadowSize) {
      sunLight.shadow.mapSize.set(qp.shadowSize, qp.shadowSize);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
    camera.far = qp.far;
    camera.updateProjectionMatrix();
    if (qualityLabelEl) qualityLabelEl.textContent = qp.label;
    if (notify) showToast(`渲染画质 · ${qp.label}档`, 2.0);
  }
  function cycleQuality() { applyQuality(qualityIdx + 1, true); }
  if (qualityIdx !== 0) applyQuality(qualityIdx, false);

  // 同步千里江山 360° 中键环绕视距与全模式鼠标拖拽视角！
  const PITCH_MIN = -0.85;
  const PITCH_MAX = 0.85;
  const safePitch = v => Number.isFinite(v) ? THREE.MathUtils.clamp(v, PITCH_MIN, PITCH_MAX) : 0;
  const DRAG_YAW_SENS = 0.0052;
  const DRAG_PITCH_SENS = 0.0044;
  const INTERACTIVE_HUD_SELECTOR = 'button,input,select,textarea,a,[role="button"],[role="dialog"],.bl-hud,.bl-title-card,.bl-pause-card,.bl-skip-btn,.bl-map-panel,.bl-photo-bar,.sig-modal-backdrop,.sig-modal-card';
  const orbit = { active: false, dragging: false, yaw: 0, pitch: 0.16, distance: 6.4, x: 0, y: 0, pointerId: null };
  function endOrbitDrag() {
    orbit.dragging = false;
    if (orbit.pointerId !== null) {
      try {
        if (renderer.domElement.hasPointerCapture?.(orbit.pointerId)) {
          renderer.domElement.releasePointerCapture(orbit.pointerId);
        }
      } catch {}
    }
    orbit.pointerId = null;
    if (!steerDrag.active && renderer.domElement) renderer.domElement.style.cursor = '';
  }
  function snapCameraNow() {
    const p = sim.state.player;
    const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const tCam = touring.getCameraParams(cameraMode);
    const effPitch = safePitch(p.pitch);
    const cosP = Math.cos(effPitch);
    camera.up.set(0, 1, 0);
    if (cameraMode === 'first' && !orbit.active) {
      const eyeFwd = tCam?.eyeOffsetFwd ?? 0.22;
      const eyeY = p.position[1] + (tCam?.eyeHeight ?? 1.66);
      camera.position.set(p.position[0] + fx * eyeFwd, eyeY, p.position[2] + fz * eyeFwd);
      camera.lookAt(
        camera.position.x + fx * cosP * 42,
        camera.position.y + Math.sin(effPitch) * 42,
        camera.position.z + fz * cosP * 42,
      );
      camera.fov = tCam?.fov ?? 70;
      camera.updateProjectionMatrix();
      return;
    }
    const dist = Number.isFinite(tCam?.dist) ? tCam.dist : THREE.MathUtils.lerp(8, 13, THREE.MathUtils.smoothstep(p.position[1], 4, 18));
    const height = Number.isFinite(tCam?.height) ? tCam.height : THREE.MathUtils.lerp(1.65, 4.4, THREE.MathUtils.smoothstep(p.position[1], 4, 18));
    const horizDist = dist * Math.cos(effPitch * 0.55);
    const camH = Math.max(tCam ? 0.72 : 1.05, height - Math.sin(effPitch) * dist * (tCam ? 0.55 : 0.45));
    const cx = p.position[0] - fx * horizDist;
    const cz = p.position[2] - fz * horizDist;
    camera.position.set(cx, Math.max(world.surfaceYAt(cx, cz) + 0.95, p.position[1] + camH), cz);
    if (touring.mode !== 'flight') {
      touring.resolveCameraCollision(p.position[0], p.position[1] + 1.48, p.position[2], camera.position);
    }
    const lookDist = tCam ? 24 : 32;
    camera.lookAt(
      p.position[0] + fx * cosP * lookDist,
      p.position[1] + (tCam?.lookUp ?? Math.min(2, height)) + Math.sin(effPitch) * lookDist,
      p.position[2] + fz * cosP * lookDist,
    );
    camera.fov = tCam?.fov ?? 62;
    camera.updateProjectionMatrix();
  }

  let toastTimer = 0;
  function showToast(msg, sec = 3.0) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), sec * 1000);
  }

  // 视角模式与状态（完全去除鼠标锁定，绝不与按钮/页面点击冲突！）
  const cameraModes = ['follow', 'first', 'side', 'aerial'];
  const cameraModeName = m => m === 'first' ? (touring.isCarriage ? '车厢坐乘' : '第一人称') : m === 'side' ? '侧跟' : m === 'aerial' ? '航拍' : '跟随';
  let cameraMode = 'follow';
  let paused = false;
  let introActive = false;
  let introElapsed = 0;
  const INTRO_DURATION = 5.4;
  const keys = new Set();
  const pointer = { x: 0, y: 0 };
  let pointerActiveUntil = 0;
  const steerDrag = { active: false, x: 0, y: 0, pointerId: null, btnMask: 0, flightPitch: -0.06 };
  function endSteerDrag() {
    steerDrag.active = false;
    if (steerDrag.pointerId !== null) {
      try {
        if (renderer.domElement.hasPointerCapture?.(steerDrag.pointerId)) {
          renderer.domElement.releasePointerCapture(steerDrag.pointerId);
        }
      } catch {}
    }
    steerDrag.pointerId = null;
    steerDrag.btnMask = 0;
    if (!orbit.dragging && renderer.domElement) renderer.domElement.style.cursor = '';
  }

  const dead = (v, dz = 0.16) => Math.abs(v) < dz ? 0 : Math.sign(v) * (Math.abs(v) - dz) / (1 - dz);

  // 入京 3D 电影级飞掠开场曲线（高空俯瞰朱雀门 -> 州桥夜市 -> 樊楼与宣德门五凤楼 -> 丝滑回落至主角剑后！）
  const introPosCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(105, 168, 1160),
    new THREE.Vector3(-72, 118, 920),
    new THREE.Vector3(46, 72, 748),
    new THREE.Vector3(0, BIANLIANG_SPEC.startPosition[1] + 3.2, BIANLIANG_SPEC.startPosition[2] + 7.4),
  ]);
  const introLookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 24, 340),
    new THREE.Vector3(24, 28, 360),
    new THREE.Vector3(0, 32, 460),
    new THREE.Vector3(0, BIANLIANG_SPEC.startPosition[1] + 1.8, BIANLIANG_SPEC.startPosition[2] - 14),
  ]);
  const introCamPos = new THREE.Vector3();
  const introLookPt = new THREE.Vector3();

  function finishOpeningIntro(silent = false) {
    if (!introActive) return;
    introActive = false;
    cinematicEl.classList.remove('active');
    hudEl.classList.remove('is-hidden-intro');
    if (!silent) {
      showToast('已御剑抵达「京都汴梁 · 东京开封府」· 按 N 赏东京夜市', 3.8);
    }
  }

  function startOpeningIntro() {
    paused = false;
    pauseEl.classList.remove('open');
    keys.clear();
    pointer.x = pointer.y = 0;
    sim.state.player.position = [...BIANLIANG_SPEC.startPosition];
    sim.state.player.velocity = [0, 0, 0];
    sim.state.player.yaw = BIANLIANG_SPEC.startYaw;
    sim.state.player.pitch = -0.06;
    steerDrag.flightPitch = -0.06;
    sim.forwardSpeed = 0;
    endOrbitDrag();
    endSteerDrag();
    introActive = true;
    introElapsed = 0;
    hudEl.classList.add('is-hidden-intro');
    cinematicEl.classList.add('active');
    if (cinematicCenterEl) cinematicCenterEl.style.opacity = '1';
  }

  function setPaused(next) {
    if (introActive) finishOpeningIntro(true);
    paused = next;
    pauseEl.classList.toggle('open', paused);
    keys.clear();
    pointer.x = pointer.y = 0;
    if (paused) { endOrbitDrag(); endSteerDrag(); }
  }
  function cycleCameraMode() {
    const idx = (cameraModes.indexOf(cameraMode) + 1) % cameraModes.length;
    cameraMode = cameraModes[idx];
    if (cameraMode === 'first') {
      endOrbitDrag();
      orbit.active = false;
    }
    camLabelEl.textContent = cameraModeName(cameraMode);
    showToast(`视角已切换 · ${cameraModeName(cameraMode)}`, 2.2);
  }
  function syncClockHud(snap) {
    const txt = `第${snap.day}日·${snap.subName} ${snap.clockStr}`;
    if (txt !== lastClockHudText && timeLabelEl) {
      timeLabelEl.textContent = txt;
      lastClockHudText = txt;
    }
  }
  function cycleTimeOfDay() {
    const kf = timeSystem.cycleNextPreset();
    applyAtmosphere(false, true);
    const snap = timeSystem.getSnapshot();
    syncClockHud(snap);
    world.update(0.016, elapsed, snap.nightFactor, camera.position, snap);
    showToast(`第${snap.day}日 ${snap.subName}（${kf.name}）· ${kf.toast}`, 3.4);
  }
  function cycleTimeFlowSpeed() {
    timeSystem.cycleTimeScale();
    const lbl = timeSystem.getTimeScaleLabel();
    if (clockLabelEl) clockLabelEl.textContent = lbl;
    showToast(`大宋十二时辰 · ${lbl}模式 (K)`, 2.2);
  }
  function cycleWeather() {
    weatherIndex = (weatherIndex + 1) % WEATHER_PRESETS.length;
    const wp = WEATHER_PRESETS[weatherIndex];
    applyAtmosphere(false);
    weatherLabelEl.textContent = `${wp.name} · ${wp.windTag}`;
    showToast(`天象风候 · ${wp.name}（${wp.windTag}）`, 2.6);
  }
  function exitToMainWorld() {
    if (isEmbedded) {
      window.parent.postMessage({ type: 'exit-bianliang-realm' }, '*');
    } else {
      window.location.href = './index.html';
    }
  }
  function openMainTeleportPicker() {
    if (isEmbedded) {
      window.parent.postMessage({ type: 'open-realm-teleport-picker', realmId: 'bianliang' }, '*');
    } else {
      exitToMainWorld();
    }
  }
  function teleportLocal(pos, yaw, label, pitch = -0.08) {
    if (touring.mode !== 'flight') touring.setMode('flight', { silent: true });
    if (uiKit?.isPhotoOpen) uiKit.setPhotoOpen(false);
    sim.state.player.position = [...pos];
    sim.state.player.velocity = [0, 0, 0];
    sim.state.player.yaw = yaw;
    sim.state.player.pitch = pitch;
    steerDrag.flightPitch = THREE.MathUtils.clamp(pitch, PITCH_MIN, PITCH_MAX);
    sim.forwardSpeed = 0;
    orbit.active = false;
    endOrbitDrag();
    endSteerDrag();
    setPaused(false);
    snapCameraNow();
    updateFollowingSunShadow(pos[0], pos[1], pos[2], true);
    if (uiKit?.isMapOpen) uiKit.redrawMap(sim.state.player, label);
    showToast(`御剑直抵 · ${label}`, 2.6);
  }

  const mapBtnEl = document.getElementById('bl-map-btn');
  const topHudEl = hudEl.querySelector('.bl-top');
  function measureTopHud() {
    if (!topHudEl) return;
    const rect = topHudEl.getBoundingClientRect();
    const bottom = Math.max(76, Math.round(rect.bottom || 96));
    document.documentElement.style.setProperty('--bl-hud-top', `${bottom}px`);
  }

  // 宋刻《东京开封府城坊舆图》(Tab 非阻塞悬浮面板) + 《东京梦华录》17 地标风物图鉴 + 画卷取景拍照 (O) + 隐去界面 (U)
  const uiKit = createBianliangUIKit({
    appEl,
    world,
    camera,
    renderer,
    scene,
    onTeleport: teleportLocal,
    onShowToast: showToast,
    onPauseChange: isPhoto => {
      paused = Boolean(isPhoto);
      if (paused) { keys.clear(); pointer.x = pointer.y = 0; endOrbitDrag(); endSteerDrag(); }
    },
    onMapOpenChange: isOpen => {
      mapBtnEl?.classList.toggle('is-active', Boolean(isOpen));
      mapBtnEl?.setAttribute('aria-expanded', String(Boolean(isOpen)));
      if (isOpen) { measureTopHud(); endOrbitDrag(); endSteerDrag(); }
    },
  });
  activeUiKit = uiKit;

  // UI 按钮事件绑定
  mapBtnEl.setAttribute('aria-expanded', 'false');
  mapBtnEl.addEventListener('click', e => {
    e.currentTarget.blur();
    audio.unlock();
    measureTopHud();
    uiKit.toggleMap(sim.state.player);
  }, { signal: events.signal });
  const interiorGuide = createSongInteriorGuide({
    scene,
    appEl,
    entries: world.enterableHalls || [],
    theme: 'bianliang',
    onEnterHall: entry => {
      audio.unlock();
      if (introActive) finishOpeningIntro();
      if (uiKit.isMapOpen) uiKit.setMapOpen(false);
      if (uiKit.isPhotoOpen) uiKit.setPhotoOpen(false);
      const ax = entry.arrivalPos[0], az = entry.arrivalPos[2];
      const groundY = world.surfaceYAt ? world.surfaceYAt(ax, az, entry.arrivalPos[1] + 2.2) : entry.arrivalPos[1];
      sim.state.player.position = [ax, groundY + 0.08, az];
      sim.state.player.velocity = [0, 0, 0];
      sim.state.player.yaw = entry.arrivalYaw ?? 0;
      sim.state.player.pitch = -0.04;
      steerDrag.flightPitch = -0.04;
      sim.forwardSpeed = 0;
      orbit.active = false;
      endOrbitDrag();
      endSteerDrag();
      setPaused(false);
      if (touring.mode !== 'walk') touring.setMode('walk', { silent: true });
      snapCameraNow();
      updateFollowingSunShadow(ax, groundY, az, true);
      showToast(`已抵「${entry.name}」正门 · 按 W 跨槛步入游赏`, 3.4);
    },
  });
  activeInteriorGuide = interiorGuide;
  document.getElementById('bl-halls-btn').addEventListener('click', () => {
    audio.unlock();
    if (uiKit.isMapOpen) uiKit.setMapOpen(false);
    if (uiKit.isPhotoOpen) uiKit.setPhotoOpen(false);
    if (paused) setPaused(false);
    interiorGuide.togglePanel(sim.state.player.position);
  }, { signal: events.signal });
  document.getElementById('bl-open-halls').addEventListener('click', () => {
    audio.unlock();
    setPaused(false);
    interiorGuide.openPanel(sim.state.player.position);
  }, { signal: events.signal });
  walkBtnEl.addEventListener('click', () => { audio.unlock(); toggleWalkingMode(); }, { signal: events.signal });
  carriageBtnEl.addEventListener('click', () => { audio.unlock(); toggleCarriageMode(); }, { signal: events.signal });
  boatBtnEl.addEventListener('click', () => { audio.unlock(); toggleBoatingMode(); }, { signal: events.signal });
  document.getElementById('bl-photo-btn').addEventListener('click', () => {
    audio.unlock();
    if (uiKit.isMapOpen) uiKit.setMapOpen(false);
    if (paused && !uiKit.isPhotoOpen) setPaused(false);
    uiKit.togglePhoto();
  }, { signal: events.signal });
  document.getElementById('bl-audio-btn').addEventListener('click', toggleAudioMute, { signal: events.signal });
  document.getElementById('bl-speed-btn').addEventListener('click', () => { audio.unlock(); cycleSpeedScale(); }, { signal: events.signal });
  document.getElementById('bl-quality-btn').addEventListener('click', cycleQuality, { signal: events.signal });
  document.getElementById('bl-cam-btn').addEventListener('click', cycleCameraMode, { signal: events.signal });
  document.getElementById('bl-time-btn').addEventListener('click', cycleTimeOfDay, { signal: events.signal });
  document.getElementById('bl-clock-btn').addEventListener('click', cycleTimeFlowSpeed, { signal: events.signal });
  document.getElementById('bl-weather-btn').addEventListener('click', cycleWeather, { signal: events.signal });
  document.getElementById('bl-teleport-btn').addEventListener('click', openMainTeleportPicker, { signal: events.signal });
  document.getElementById('bl-return-btn').addEventListener('click', exitToMainWorld, { signal: events.signal });
  document.getElementById('bl-pause-btn').addEventListener('click', e => { e.stopPropagation(); setPaused(!paused); }, { signal: events.signal });
  document.getElementById('bl-resume-btn').addEventListener('click', () => setPaused(false), { signal: events.signal });
  document.getElementById('bl-pause-return').addEventListener('click', exitToMainWorld, { signal: events.signal });
  document.getElementById('bl-skip-intro-btn').addEventListener('click', () => finishOpeningIntro(), { signal: events.signal });
  document.getElementById('bl-replay-intro').addEventListener('click', () => startOpeningIntro(), { signal: events.signal });
  portalBannerEl.addEventListener('click', openMainTeleportPicker, { signal: events.signal });
  document.getElementById('bl-jump-fourrivers').addEventListener('click', () => teleportLocal([0, 980, 2120], 0, '九天俯瞰 · 四河贯都全城水网与五大分区', -0.66), { signal: events.signal });
  document.getElementById('bl-jump-market').addEventListener('click', () => teleportLocal([0, 15, 530], 0, '州桥夜市彩棚食肆与十里御街御廊', -0.10), { signal: events.signal });
  document.getElementById('bl-jump-commercial-street').addEventListener('click', () => teleportLocal([62, 5.8, 612], Math.PI * 0.5, '州桥东市 · 宋韵繁华商业步行长街', -0.06), { signal: events.signal });
  document.getElementById('bl-jump-procession').addEventListener('click', () => {
    const snapBefore = timeSystem.getSnapshot();
    if (snapBefore.nightFactor >= 0.45 || snapBefore.hour < 8.0 || snapBefore.hour >= 17.0) {
      timeSystem.jumpToKeyframe(1); // 切至辰巳晴翠 08:30
      applyAtmosphere(false, true);
      syncClockHud(timeSystem.getSnapshot());
    }
    world.imperialProcession?.summonNearZhouqiao?.();
    teleportLocal([16, 11.5, 492], -0.34, '大驾卤簿 · 官家玉辇与皇后凤辇正巡幸过州桥！', -0.14);
  }, { signal: events.signal });
  document.getElementById('bl-jump-washe').addEventListener('click', () => teleportLocal([512, 28, 378], 0.28, '商业街 · 桑家瓦子勾栏与青楼水巷小河', -0.18), { signal: events.signal });
  document.getElementById('bl-jump-palace').addEventListener('click', () => teleportLocal([26, 22, 218], -0.36, '北宋宫城 · 宣德门五门禁军与大庆殿', -0.14), { signal: events.signal });
  document.getElementById('bl-jump-daqing').addEventListener('click', () => teleportLocal([24, 17, 46], -0.36, '大庆殿三层青白石须弥座勾栏与三出陛', -0.10), { signal: events.signal });
  document.getElementById('bl-jump-ironlake').addEventListener('click', () => teleportLocal([540, 56, -910], 0.55, '东北外城 · 开宝寺十三层琉璃铁塔与五丈河', -0.10), { signal: events.signal });
  document.getElementById('bl-jump-genyue').addEventListener('click', () => teleportLocal([58, 52, -432], -0.16, '大内后苑 · 延福宫 · 景龙门复道与东北艮岳', -0.22), { signal: events.signal });
  document.getElementById('bl-jump-fanlou').addEventListener('click', () => teleportLocal([335, 26, -62], 0, '东华门外景明坊 · 樊楼五阁与竹木彩楼欢门', -0.14), { signal: events.signal });
  document.getElementById('bl-jump-jiaofang').addEventListener('click', () => teleportLocal([314, 24, 48], 0.36, '宣徽院教坊司 · 梨园正殿与霓裳露台歌舞', -0.25), { signal: events.signal });
  document.getElementById('bl-jump-rainbow').addEventListener('click', () => teleportLocal([1602, 22, 1118], 0.78, '《清明上河图》经典编木无柱大虹桥与倒桅大漕船', -0.16), { signal: events.signal });
  document.getElementById('bl-jump-jinming').addEventListener('click', () => teleportLocal([-1495, 52, 515], -0.98, '西郊自然曲岸金明池 · 虎翼水军演武练兵', -0.22), { signal: events.signal });
  document.getElementById('bl-jump-poor').addEventListener('click', () => teleportLocal([525, 38, 1410], 0.83, '东南外城蔡河 · 繁塔与贫民茅舍区', -0.20), { signal: events.signal });
  document.getElementById('bl-jump-nanxun').addEventListener('click', () => teleportLocal([28, 15, 1612], -0.30, '外城正南 · 南薰门砖券圆弧拱门洞、瓮城与绿堤守军', -0.06), { signal: events.signal });
  document.getElementById('bl-jump-night').addEventListener('click', () => {
    timeSystem.jumpToKeyframe(4); // 东京夜市 21:00
    applyAtmosphere(false, true);
    const snap = timeSystem.getSnapshot();
    syncClockHud(snap);
    setPaused(false);
    showToast('戌亥东京夜市 · 暮鼓闭门，州桥樊楼万家灯火璀璨绽放！', 3.2);
  }, { signal: events.signal });

  // 键盘与鼠标事件（100% 同步千里江山丝滑手感：零鼠标锁定冲突 + 中键 360° 环绕 + Tab 舆图 + F 漫步踏水 + B 泛舟 + O 取景 + U 隐藏 UI + M 静音！）
  addEventListener('keydown', e => {
    audio.unlock();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (introActive) {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape' || e.code === 'KeyW') {
        e.preventDefault();
        finishOpeningIntro();
      }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (interiorGuide.isPanelOpen) { interiorGuide.closePanel(); return; }
      if (uiKit.isPhotoOpen) { uiKit.setPhotoOpen(false); return; }
      setPaused(!paused);
      return;
    }
    if (e.code === 'KeyI') {
      e.preventDefault();
      if (uiKit.isMapOpen) uiKit.setMapOpen(false);
      if (uiKit.isPhotoOpen) uiKit.setPhotoOpen(false);
      if (paused) setPaused(false);
      interiorGuide.togglePanel(sim.state.player.position);
      return;
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (uiKit.isPhotoOpen) uiKit.setPhotoOpen(false);
      measureTopHud();
      uiKit.toggleMap(sim.state.player);
      if (uiKit.isMapOpen) { endOrbitDrag(); endSteerDrag(); }
      return;
    }
    if (e.code === 'KeyO') {
      e.preventDefault();
      if (uiKit.isMapOpen) uiKit.setMapOpen(false);
      if (paused && !uiKit.isPhotoOpen) setPaused(false);
      uiKit.togglePhoto();
      return;
    }
    if (e.code === 'KeyU') {
      e.preventDefault();
      uiKit.toggleUIHidden();
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      toggleAudioMute();
      return;
    }
    if (e.code === 'KeyG' || e.code === 'KeyJ') {
      e.preventDefault();
      openMainTeleportPicker();
      return;
    }
    if (e.code === 'KeyF' && paused) { setPaused(false); toggleWalkingMode(); return; }
    if (paused || uiKit.isPhotoOpen || interiorGuide.isPanelOpen) return;
    if (e.code === 'KeyF') { toggleWalkingMode(); return; }
    if (e.code === 'KeyC') { toggleCarriageMode(); return; }
    if (e.code === 'KeyB') { toggleBoatingMode(); return; }
    if (e.code === 'Space' && (touring.isBoating || touring.isCarriage)) { touring.toggleAutoCruise(); return; }
    if (e.code === 'KeyV') { cycleCameraMode(); snapCameraNow(); return; }
    if (e.code === 'KeyN') { cycleTimeOfDay(); return; }
    if (e.code === 'KeyK') { cycleTimeFlowSpeed(); return; }
    if (e.code === 'KeyT') { cycleWeather(); return; }
    if (e.code === 'KeyW') { endOrbitDrag(); orbit.active = false; pointer.x = pointer.y = 0; }
    keys.add(e.code);
  }, { signal: events.signal });
  addEventListener('keyup', e => keys.delete(e.code), { signal: events.signal });
  addEventListener('blur', () => { keys.clear(); pointer.x = pointer.y = 0; endOrbitDrag(); endSteerDrag(); }, { signal: events.signal });

  addEventListener('pointermove', e => {
    if (paused || introActive || uiKit.isPhotoOpen || interiorGuide.isPanelOpen) {
      endOrbitDrag();
      endSteerDrag();
      return;
    }
    if (orbit.dragging) {
      if (orbit.pointerId !== null && e.pointerId !== orbit.pointerId) return;
      if (typeof e.buttons === 'number' && !(e.buttons & 4)) { endOrbitDrag(); return; }
      orbit.yaw -= (e.clientX - orbit.x) * 0.007;
      orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + (e.clientY - orbit.y) * 0.005, -0.3, 1.12);
      orbit.x = e.clientX;
      orbit.y = e.clientY;
      return;
    }
    if (steerDrag.active) {
      if (steerDrag.pointerId !== null && e.pointerId !== steerDrag.pointerId) return;
      if (typeof e.buttons === 'number' && !(e.buttons & steerDrag.btnMask)) { endSteerDrag(); return; }
      const dx = THREE.MathUtils.clamp(e.clientX - steerDrag.x, -240, 240);
      const dy = THREE.MathUtils.clamp(e.clientY - steerDrag.y, -240, 240);
      steerDrag.x = e.clientX;
      steerDrag.y = e.clientY;
      if (dx !== 0 || dy !== 0) {
        const p = sim.state.player;
        p.yaw = Math.atan2(Math.sin(p.yaw + dx * DRAG_YAW_SENS), Math.cos(p.yaw + dx * DRAG_YAW_SENS));
        if (touring.mode === 'flight') {
          steerDrag.flightPitch = THREE.MathUtils.clamp(steerDrag.flightPitch - dy * DRAG_PITCH_SENS, PITCH_MIN, PITCH_MAX);
          p.pitch = steerDrag.flightPitch;
        } else {
          p.pitch = THREE.MathUtils.clamp(p.pitch - dy * DRAG_PITCH_SENS, PITCH_MIN, PITCH_MAX);
        }
      }
      return;
    }
  }, { signal: events.signal });
  renderer.domElement.addEventListener('pointerleave', () => { pointer.x = pointer.y = 0; }, { signal: events.signal });
  renderer.domElement.addEventListener('pointerdown', e => {
    audio.unlock();
    if (e.pointerType === 'touch') return;
    if (e.target !== renderer.domElement || e.target?.closest?.(INTERACTIVE_HUD_SELECTOR)) return;
    if (paused || introActive || uiKit.isPhotoOpen || interiorGuide.isPanelOpen) return;
    if (orbit.dragging || steerDrag.active) return;
    if (e.button === 1) {
      e.preventDefault();
      endSteerDrag();
      orbit.active = orbit.dragging = true;
      orbit.x = e.clientX;
      orbit.y = e.clientY;
      pointer.x = pointer.y = 0;
      orbit.pointerId = e.pointerId;
      renderer.domElement.style.cursor = 'grabbing';
      try { renderer.domElement.setPointerCapture?.(e.pointerId); } catch {}
      return;
    }
    // 御剑 / 漫步 / 坐马车 / 泛舟全模式支持左键或右键按住拖拽 2D 视角（上下仰俯角松手持久化，绝不回弹！）
    if (e.button === 0 || e.button === 2) {
      e.preventDefault();
      endOrbitDrag();
      orbit.active = false;
      steerDrag.active = true;
      steerDrag.x = e.clientX;
      steerDrag.y = e.clientY;
      steerDrag.pointerId = e.pointerId;
      steerDrag.btnMask = e.button === 2 ? 2 : 1;
      pointer.x = pointer.y = 0;
      renderer.domElement.style.cursor = 'grabbing';
      try { renderer.domElement.setPointerCapture?.(e.pointerId); } catch {}
    }
  }, { signal: events.signal });
  renderer.domElement.addEventListener('contextmenu', e => { e.preventDefault(); }, { signal: events.signal });
  addEventListener('pointerup', e => {
    if (orbit.dragging && e.pointerId === orbit.pointerId) endOrbitDrag();
    if (steerDrag.active && e.pointerId === steerDrag.pointerId) endSteerDrag();
  }, { signal: events.signal });
  addEventListener('pointercancel', e => {
    if (orbit.dragging && e.pointerId === orbit.pointerId) endOrbitDrag();
    if (steerDrag.active && e.pointerId === steerDrag.pointerId) endSteerDrag();
  }, { signal: events.signal });
  renderer.domElement.addEventListener('lostpointercapture', e => {
    if (orbit.dragging && e.pointerId === orbit.pointerId) endOrbitDrag();
    if (steerDrag.active && e.pointerId === steerDrag.pointerId) endSteerDrag();
  }, { signal: events.signal });
  renderer.domElement.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); }, { signal: events.signal });
  renderer.domElement.addEventListener('wheel', e => {
    if (paused || introActive || interiorGuide.isPanelOpen || !orbit.active) return;
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    orbit.distance = THREE.MathUtils.clamp(orbit.distance * Math.exp(delta * 0.0015), 2.4, 24);
  }, { passive: false, signal: events.signal });
  renderer.domElement.addEventListener('click', () => {
    if (introActive) finishOpeningIntro();
  }, { signal: events.signal });

  // 监听主世界发来的指令（跨框键位转发 / 跨界传送仪式）
  addEventListener('message', e => {
    const d = e?.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'dispose-bianliang-realm') {
      disposeRealmSync({ deferRenderer: true });
    } else if (d.type === 'realm-key-event' && d.code) {
      window.dispatchEvent(new KeyboardEvent(d.down ? 'keydown' : 'keyup', {
        code: d.code,
        key: d.key || '',
        repeat: Boolean(d.repeat),
        bubbles: true,
        cancelable: true,
      }));
    } else if (d.type === 'start-realm-teleport-ritual') {
      showToast(`乾坤化虹 · 正在前往 ${d.targetName || '千里江山'}…`, 2.0);
      setTimeout(() => {
        window.parent.postMessage({ type: 'complete-realm-teleport', targetId: d.targetId }, '*');
      }, 650);
    } else if (d.type === 'cancel-realm-teleport-picker') {
      keys.clear();
      pointer.x = pointer.y = 0;
    }
  }, { signal: events.signal });

  // 视口自适应（杜绝窄屏拉伸）
  const syncSize = () => {
    if (realmDisposed) return;
    const w = Math.max(1, window.innerWidth || 1280);
    const h = Math.max(1, window.innerHeight || 720);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    measureTopHud();
  };
  addEventListener('resize', syncSize, { signal: events.signal });
  syncSize();

  // 地标名称实时播报（严格对应孟凡人考古版北宋东京城坐标！）
  const BL_LANDMARKS = [
    { name: '北宋宫城 · 大庆殿外朝（「工」字型九间正殿与东西挟殿）', x: 0, z: -18, r: 120 },
    { name: '北宋宫城 · 文德殿西轴常朝正衙与垂拱/福宁殿', x: -150, z: -120, r: 135 },
    { name: '北宋宫城 · 宣德门列五门与子母双阙广场', x: 0, z: 165, r: 115 },
    { name: '宫城西北 · 大内后苑瑶池与拱辰门', x: -60, z: -480, r: 130 },
    { name: '拱辰门北 · 延福宫（延福五位）与宴春阁', x: -120, z: -640, r: 155 },
    { name: '跨街天桥 · 景龙门复道', x: 120, z: -630, r: 65 },
    { name: '内城东北 · 艮岳（万岁山/介亭/大方沼）与上清宝箓宫', x: 310, z: -580, r: 160 },
    { name: '东华门外景明坊 · 樊楼五阁与竹木彩楼欢门', x: 335, z: -150, r: 90 },
    { name: '宣徽院教坊司 · 梨园正殿与霓裳露台歌舞', x: 335, z: -10, r: 80 },
    { name: '州桥之东 · 大相国寺（万人交易大伽蓝）', x: 265, z: 305, r: 115 },
    { name: '州桥之西 · 开封府署（包拯府衙）', x: -255, z: 305, r: 105 },
    { name: '潘楼街与青楼水巷 · 桑家瓦子勾栏与翠红楼歌馆', x: 530, z: 205, r: 145 },
    { name: '东北外城五丈河畔 · 开宝寺十三层琉璃铁塔与铁塔荷湾', x: 640, z: -1040, r: 165 },
    { name: '东南外城蔡河东岸 · 天清寺六角九层繁塔与贫民茅舍区', x: 645, z: 1310, r: 140 },
    { name: '龙津桥南 · 太学文庙与九十九米孔子圣像礼乐广场', x: 220, z: 1245, r: 220 },
    { name: '汴河御轴 · 州桥夜市与十里御街御廊', x: 0, z: 460, r: 125 },
    { name: '蔡河御轴 · 龙津桥晓市', x: 0, z: 860, r: 110 },
    { name: '东郊汴河 · 《清明上河图》经典编木无柱大虹桥与倒桅大漕船', x: 1640, z: 1050, r: 165 },
    { name: '新郑门外道北 · 自然曲岸金明池与虎翼水军演武校场', x: -1680, z: 400, r: 240 },
    { name: '新郑门外道南 · 琼林苑进士御宴自然曲湖', x: -1690, z: 700, r: 165 },
    { name: '内城正南 · 朱雀门与东西夜市门洞', x: 0, z: 740, r: 105 },
    { name: '外城正南 · 南薰门长方形直门两重瓮城', x: 0, z: 1520, r: 135 },
  ];

  // 首帧预热渲染（确保帷幕散开瞬间 100% 满帧出画，零黑屏！）
  camera.position.copy(introPosCurve.getPoint(0));
  camera.lookAt(introLookCurve.getPoint(0));
  heroPlayer.position.fromArray(sim.state.player.position);
  updateHero(heroPlayer, 0.016, 0, { player: sim.state.player });
  updateFollowingSunShadow(0, 20, 620);
  const bootSnap = timeSystem.getSnapshot();
  syncClockHud(bootSnap);
  world.update(0.016, 0, bootSnap.nightFactor, null, bootSnap);
  skySystem.update(0, 0, camera.position);
  scene.updateMatrixWorld(true);
  scene.matrixAutoUpdate = false;
  world.setWaterMirrorWarmupDefer?.(2);
  setBootProgress(94, '多核并行预热 WebGPU 皇都与御剑管线…');
  await nextPaint();
  if (realmDisposed) return;
  inFlightWarmup = Promise.resolve(precompileSceneMaterialsAsync(renderer, scene, camera, [
    world.root,
    heroPlayer,
    effects?.air,
    effects?.airOuter,
    effects?.qiShield,
    effects?.qiRings?.[0]?.mesh,
    effects?.trace,
    effects?.rippleMesh,
    effects?.waterWake,
    effects?.sprayWings,
    effects?.mist,
  ].filter(Boolean))).catch(() => {});
  await inFlightWarmup;
  inFlightWarmup = null;
  if (realmDisposed) return;
  pipeline.render();

  setBootProgress(100, '画卷已展 · 御剑入京！');
  await nextPaint();
  if (realmDisposed) return;
  if (bootEl) bootEl.classList.add('is-done');
  startOpeningIntro();

  // 主循环
  const lookTarget = new THREE.Vector3();
  const desiredCam = new THREE.Vector3();
  let lastT = null;
  let elapsed = 0;
  let fpsCount = 0;
  let fpsAccum = 0;
  let liveFps = 60;
  let lastHudText = '';
  let lastFov = 62;
  let discoveryTimer = 0;
  let lastAnnouncedOutingId = 0;
  let returnPortalLatched = false;
  let returnPortalCooldown = 1.2;

  function frame(now) {
    if (realmDisposed) return;
    rafId = requestAnimationFrame(frame);
    const dt = lastT === null ? 0.016 : Math.min(0.05, Math.max(0, (now - lastT) / 1000));
    lastT = now;

    fpsCount++;
    fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      liveFps = Math.round(fpsCount / Math.max(0.001, fpsAccum));
      fpsCount = 0;
      fpsAccum = 0;
    }

    const wpNow = WEATHER_PRESETS[weatherIndex];
    let timeSnap = timeSystem.getSnapshot();

    if (!paused) {
      elapsed += dt;
      timeSnap = timeSystem.update(dt);
      if (timeSystem.timeScale > 0) {
        atmoSyncAccum += dt;
        if (atmoSyncAccum >= 0.80) {
          atmoSyncAccum = 0;
          applyAtmosphere(false, false);
        }
      }
      syncClockHud(timeSnap);
      updateGlobalWind(dt, { targetStrength: wpNow.wind, rainIntensity: wpNow.rain });
      const heroPosNow = {
        x: sim.state.player.position[0],
        y: sim.state.player.position[1],
        z: sim.state.player.position[2],
        active: touring.mode === 'walk',
      };
      world.update(dt, elapsed, timeSnap.nightFactor, camera.position, timeSnap, heroPosNow);

      if (introActive) {
        introElapsed += dt;
        const rawT = THREE.MathUtils.clamp(introElapsed / INTRO_DURATION, 0, 1);
        const easeT = rawT < 0.5
          ? 2 * rawT * rawT
          : 1 - Math.pow(-2 * rawT + 2, 2) * 0.5;
        introPosCurve.getPoint(easeT, introCamPos);
        introLookCurve.getPoint(easeT, introLookPt);
        camera.position.copy(introCamPos);
        camera.lookAt(introLookPt);
        camera.fov = THREE.MathUtils.lerp(54, 62, easeT);
        camera.updateProjectionMatrix();

        const p = sim.state.player;
        heroPlayer.position.fromArray(p.position);
        heroPlayer.rotation.set(p.pitch * 0.4, -p.yaw, 0, 'YXZ');
        if (heroPlayer.userData?.hero?.rider) heroPlayer.userData.hero.rider.visible = true;
        updateHero(heroPlayer, dt, elapsed, { player: p });
        effects.update(dt, elapsed, sim.state, { firstPerson: false });

        if (cinematicCenterEl) {
          const titleAlpha = THREE.MathUtils.smoothstep(rawT, 0.14, 0.28) * (1 - THREE.MathUtils.smoothstep(rawT, 0.70, 0.90));
          cinematicCenterEl.style.opacity = titleAlpha.toFixed(3);
        }

        updateFollowingSunShadow(introLookPt.x * 0.4 + introCamPos.x * 0.6, introLookPt.y, introLookPt.z * 0.4 + introCamPos.z * 0.6);
        skySystem.update(dt, elapsed, camera.position);
        windRibbons.update(elapsed, camera.position);
        rainSystem.update(elapsed, camera.position);

        if (rawT >= 1.0) finishOpeningIntro();
      } else {
        if (orbit.active) {
          orbit.yaw += ((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)) * dt;
          orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * dt * 0.65, -0.3, 1.12);
        }
        const keyTurn = keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
        const keyPitch = keys.has('ArrowUp') ? 0.65 : (keys.has('ArrowDown') ? -0.65 : 0);
        const turnInput = orbit.active ? 0 : keyTurn;
        const pitchInput = orbit.active ? 0 : keyPitch;

        if (touring.mode === 'flight') {
          if (!orbit.active) {
            const keyPitchDir = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
            if (keyPitchDir !== 0) {
              steerDrag.flightPitch = THREE.MathUtils.clamp(steerDrag.flightPitch + keyPitchDir * 1.05 * dt, PITCH_MIN, PITCH_MAX);
            }
          }
          const input = {
            forward: keys.has('KeyW') ? 1 : 0,
            turn: turnInput,
            pitch: THREE.MathUtils.clamp(steerDrag.flightPitch / 0.95, -1, 1),
            lift: (keys.has('Space') || keys.has('KeyE')) ? 1 : (keys.has('KeyQ') ? -1 : 0),
            boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
            brake: keys.has('KeyS'),
          };
          sim.update(dt, input);
          const p = sim.state.player;
          p.position[0] = THREE.MathUtils.clamp(p.position[0], -2720, 2720);
          p.position[2] = THREE.MathUtils.clamp(p.position[2], -2720, 2720);
          p.position[1] = THREE.MathUtils.clamp(p.position[1], 1.8, 1080);
          touring.update(dt, elapsed, { nightFactor: timeSnap.nightFactor });
        } else {
          touring.update(dt, elapsed, {
            forward: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
            turn: turnInput,
            pitchInput,
            boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
            jump: keys.has('Space'),
            nightFactor: timeSnap.nightFactor,
            speedScale: sim.speedScale,
          });
        }

        const p = sim.state.player;
        const isFirst = cameraMode === 'first' && !orbit.active;
        if (touring.mode === 'flight') {
          heroPlayer.position.fromArray(p.position);
          heroPlayer.rotation.set(p.pitch * 0.4, -p.yaw, p.bank * 0.35, 'YXZ');
        } else {
          touring.applyHeroPose();
        }
        if (heroPlayer.userData?.hero?.rider) heroPlayer.userData.hero.rider.visible = !isFirst;
        updateHero(heroPlayer, dt, elapsed, {
          player: p,
          touringMode: touring.mode,
          waterWalking: touring.isWaterWalking,
        });
        // 实时同步泛舟破浪 / 踏水凌波 / 低空掠水至汴河水波着色器，驱动真实凯尔文 V 字尾迹与水波涟漪！
        if (typeof world.updateWaterWake === 'function') {
          if (touring.mode === 'boat' || touring.isWaterWalking) {
            world.updateWaterWake(dt, elapsed, touring.getWaterWakeState());
          } else {
            const overW = world.groundAt.isWater(p.position[0], p.position[2], 0);
            const altW = p.position[1];
            const fxW = Math.sin(p.yaw), fzW = -Math.cos(p.yaw);
            const lowStrength = overW ? Math.max(0, 1 - THREE.MathUtils.smoothstep(altW, 2.0, 9.5)) : 0;
            world.updateWaterWake(dt, elapsed, {
              active: lowStrength > 0.01,
              mode: 'flight',
              x: p.position[0] + fxW * 2.1,
              z: p.position[2] + fzW * 2.1,
              dirX: fxW,
              dirZ: fzW,
              speed: p.speed || 0,
              boost: p.boosting ? 1 : 0,
              halfWidth: 0.36,
              strength: lowStrength,
            });
          }
        }
        if (touring.mode === 'flight') {
          effects.update(dt, elapsed, sim.state, { firstPerson: isFirst });
        }

        const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        const rx = Math.cos(p.yaw), rz = Math.sin(p.yaw);
        const tCam = touring.getCameraParams(cameraMode);
        const effPitch = safePitch(p.pitch);
        if (isFirst) {
          const walkBob = touring.isWalking && !touring.isWaterWalking && p.speed > 0.6
            ? Math.sin(elapsed * (p.speed > 7.5 ? 11.5 : 8.2)) * 0.042
            : (touring.isCarriage && p.speed > 0.4
              ? Math.sin(elapsed * (6.2 + p.speed * 0.45)) * 0.018 * Math.min(1, p.speed / 5)
              : Math.sin(elapsed * 2.15) * 0.008);
          const eyeFwd = tCam?.eyeOffsetFwd ?? 0.22;
          const eyeY = p.position[1] + (tCam?.eyeHeight ?? 1.66) + walkBob;
          camera.position.set(p.position[0] + fx * eyeFwd, eyeY, p.position[2] + fz * eyeFwd);
          const effYaw = p.yaw;
          const cosP = Math.cos(effPitch);
          lookTarget.set(
            camera.position.x + Math.sin(effYaw) * cosP * 42,
            camera.position.y + Math.sin(effPitch) * 42,
            camera.position.z - Math.cos(effYaw) * cosP * 42,
          );
          const roll = -(p.bank || 0) * (touring.isCarriage ? 0.55 : 0.20);
          camera.up.set(rx * Math.sin(roll), Math.cos(roll), rz * Math.sin(roll)).normalize();
          camera.lookAt(lookTarget);
          const targetFov = (tCam?.fov ?? 70) + Math.min(14, Math.max(0, p.speed - 22) * 0.36);
          camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-5 * dt));
        } else {
          if (camera.up.y < 0.999) camera.up.set(0, 1, 0);
          const height = Number.isFinite(tCam?.height) ? tCam.height : THREE.MathUtils.lerp(1.65, 4.4, THREE.MathUtils.smoothstep(p.position[1], 4, 18));
          const baseDist = Number.isFinite(tCam?.dist) ? tCam.dist : THREE.MathUtils.lerp(8, 13, THREE.MathUtils.smoothstep(p.position[1], 4, 18));
          let targetFov = (tCam?.fov ?? 62) + Math.min(12, Math.max(0, p.speed - 24) * 0.33);
          if (orbit.active) {
            const ang = p.yaw + orbit.yaw;
            const oDist = orbit.distance;
            const ox = p.position[0] - Math.sin(ang) * oDist * Math.cos(orbit.pitch);
            const oz = p.position[2] + Math.cos(ang) * oDist * Math.cos(orbit.pitch);
            desiredCam.set(
              ox,
              Math.max(world.surfaceYAt(ox, oz) + 0.85, p.position[1] + 1.15 + Math.sin(orbit.pitch) * oDist),
              oz,
            );
            if (touring.mode !== 'flight') {
              touring.resolveCameraCollision(p.position[0], p.position[1] + 1.48, p.position[2], desiredCam);
            }
            lookTarget.set(p.position[0], p.position[1] + 1.15, p.position[2]);
          } else {
            let dist = baseDist, camH = height, sideOff = tCam?.sideOff ?? 0;
            if (cameraMode === 'follow') {
              dist = baseDist * Math.cos(effPitch * 0.55);
              camH = Math.max(tCam ? 0.72 : 1.05, height - Math.sin(effPitch) * baseDist * (tCam ? 0.55 : 0.45));
            } else if (!tCam && cameraMode === 'side') {
              sideOff = baseDist * 0.95;
              camH = Math.max(0.9, height * 0.55 - Math.sin(effPitch) * baseDist * 0.35);
              targetFov = 60;
            } else if (!tCam && cameraMode === 'aerial') {
              dist = baseDist * 1.6;
              camH = Math.max(2.5, baseDist * 0.95 - Math.sin(effPitch) * baseDist * 0.42);
              targetFov = 54;
            } else if (tCam) {
              camH = Math.max(0.8, height - Math.sin(effPitch) * baseDist * 0.35);
            }
            const cx = p.position[0] - fx * dist + rx * sideOff;
            const cz = p.position[2] - fz * dist + rz * sideOff;
            desiredCam.set(
              cx,
              Math.max(world.surfaceYAt(cx, cz) + 0.95, p.position[1] + camH),
              cz,
            );
            if (touring.mode !== 'flight' && cameraMode !== 'aerial') {
              touring.resolveCameraCollision(p.position[0], p.position[1] + 1.48, p.position[2], desiredCam);
            }
            if (cameraMode !== 'follow') {
              lookTarget.set(p.position[0], p.position[1] + (tCam?.lookUp ?? 1.15) + Math.sin(effPitch) * 6, p.position[2]);
            } else {
              const lookDist = tCam ? 24 : 32;
              const cosP = Math.cos(effPitch);
              lookTarget.set(
                p.position[0] + fx * cosP * lookDist,
                p.position[1] + (tCam?.lookUp ?? Math.min(2.0, height)) + Math.sin(effPitch) * lookDist,
                p.position[2] + fz * cosP * lookDist,
              );
            }
          }
          camera.position.lerp(desiredCam, 1 - Math.exp(-(steerDrag.active ? 16 : 8.5) * dt));
          camera.lookAt(lookTarget);
          camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-3.5 * dt));
        }
        if (Math.abs(camera.fov - lastFov) > 0.02) {
          camera.updateProjectionMatrix();
          lastFov = camera.fov;
        }

        // 实时让阴影视锥以玩家前方 38m 为中心纹素对齐跟随（高速破空时自动降频避免每帧重绘阴影贴图！）
        updateFollowingSunShadow(p.position[0] + fx * 38, p.position[1], p.position[2] + fz * 38, false, p.speed);

        discoveryTimer += dt;
        if (discoveryTimer >= 0.35) {
          discoveryTimer = 0;
          uiKit.checkDiscovery(p.position[0], p.position[2]);
          const ip = world.imperialProcession?.state;
          if (ip?.active && ip.outingId !== lastAnnouncedOutingId && Math.hypot(p.position[0], p.position[2] - ip.z) < 95 && p.position[1] < 65) {
            lastAnnouncedOutingId = ip.outingId;
            showToast('仪仗肃穆 · 官家玉辇与皇后凤辇正出宣德门巡幸御街！', 4.2);
          }
        }

        let nearName = '京都汴梁 · 三重城郭御街坊巷';
        for (const lmItem of BL_LANDMARKS) {
          if (Math.hypot(p.position[0] - lmItem.x, p.position[2] - lmItem.z) <= lmItem.r) {
            nearName = lmItem.name;
            break;
          }
        }
        const modeTag = touring.isBoating
          ? (touring.boatAutoCruise ? '泛舟自流' : '泛舟游汴')
          : (touring.isCarriage
            ? (touring.carriageAutoCruise ? '乘车巡城' : (isFirst ? '车厢坐乘' : '乘车游汴'))
            : (touring.isWaterWalking ? '踏水凌波' : (touring.isWalking ? '落地漫步' : `海拔 ${Math.round(p.position[1])} 丈`)));
        const hudLine = `${nearName} · ${modeTag} · ${Math.round(p.speed)} m/s · ${liveFps} FPS`;
        if (hudLine !== lastHudText) {
          locSubEl.textContent = hudLine;
          lastHudText = hudLine;
        }

        if (uiKit.isMapOpen) {
          uiKit.redrawMap(p, nearName);
        }

        const rp = BIANLIANG_SPEC.returnPortal;
        const distPortalXZ = Math.hypot(p.position[0] - rp[0], p.position[2] - rp[2]);
        const distPortalY = Math.abs(p.position[1] - rp[1]);
        const inPortal = distPortalXZ < 18 && distPortalY < 16;
        portalBannerEl.classList.toggle('show', inPortal);
        if (returnPortalCooldown > 0) returnPortalCooldown = Math.max(0, returnPortalCooldown - dt);
        if (!inPortal && (distPortalXZ > 24 || distPortalY > 20)) {
          returnPortalLatched = false;
        } else if (inPortal && !returnPortalLatched && returnPortalCooldown <= 0 && !uiKit.isPhotoOpen) {
          returnPortalLatched = true;
          returnPortalCooldown = 1.6;
          if (isEmbedded) {
            keys.clear();
            pointer.x = pointer.y = 0;
            openMainTeleportPicker();
          }
        }

        skySystem.update(dt, elapsed, camera.position);
        windRibbons.update(elapsed, camera.position);
        rainSystem.update(elapsed, camera.position);
      }
    }

    interiorGuide.update(dt, elapsed, camera, sim.state.player.position, {
      hidden: introActive || uiKit.isPhotoOpen || uiKit.isUIHidden || paused,
    });

    audio.update(dt, sim.state.player, {
      paused: paused || introActive,
      walking: (touring.isWalking && !touring.isWaterWalking) || touring.isCarriage,
      windStrength: wpNow.wind,
      nearWater: touring.isBoating || touring.isWaterWalking || world.groundAt.isWater(sim.state.player.position[0], sim.state.player.position[2], 32) || world.groundAt.isInUrbanCreek(sim.state.player.position[0], sim.state.player.position[2], 14),
    });

    updateSkinnedShowcaseActors(dt, camera.position, 54);
    if (renderer.info?.reset) renderer.info.reset();
    pipeline.render();
  }
  rafId = requestAnimationFrame(frame);

  window.__bianliang = {
    sim, world, timeSystem, effects, audio, uiKit, touring, camera, renderer, pipeline, interiorGuide,
    setPaused, cycleCameraMode, cycleTimeOfDay, cycleTimeFlowSpeed, cycleWeather, cycleQuality,
    cycleSpeedScale, toggleAudioMute, toggleWalkingMode, toggleBoatingMode, toggleCarriageMode,
    teleportLocal, startOpeningIntro, finishOpeningIntro,
  };
}

initBianliangRealm();
