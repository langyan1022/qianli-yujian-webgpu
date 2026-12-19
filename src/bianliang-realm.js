import {createAlmanac} from './almanac.js';
import {updateFoliage} from './tsl/seasonal-foliage.js';
import {weatherAt, weatherWatch} from './weather/almanac.js';
import { worldTime, clockLabel } from './world-time.js';
import * as THREE from 'three/webgpu';
import {companionActions} from './companion-actions.js';
import {createCompanion} from './companion.js';
import {frameSharedSword,trackSharedSword} from './shared-flight.js';
import {clearRideView,stayOutsideCabin} from './ride-camera.js';
import {prepareSurfaceMaps} from './tsl/surface-maps.js';
import {prepareOutdoor} from './tsl/outdoor-blocks.js';
import { displayOptions,renderRatio,fitDisplay,watchScreen } from './display-mode.js';
import { bianliangSteps, BIANLIANG_SPEC } from './song-imperial-bianliang.js';
import { createBianliangSkySystem } from './bianliang-realism-kit.js';
import { createWoodlandBelt } from './world/woodland-belt.js';
import { capitalLand } from './bianliang/capital-woods.js';
import { commitVisibleMatrices } from './world/visible-matrices.js';
import { processionBatches } from './bianliang/procession-batches.js';
import { processionView } from './bianliang/procession-view.js';
import { districtCopies } from './bianliang/district-copies.js';
import { createTerrainLOD } from './world/terrain-lod.js';
import { cityView } from './bianliang/city-view.js';
import { crewDepthSamples } from './bianliang/river-crew.js';
import {capitalForest} from './bianliang/capital-forest.js';
import { WIND_BY_SKY, updateGlobalWind, createWindGustRibbons } from './wind-field.js';
import { createRainfall } from './tsl/rainfall.js';
import { createAtmosphere } from './weather/atmosphere.js';
import {clipBoom,insideRider} from './world/hero-clearance.js';
import { Simulation } from './simulation.js';
import { createHero, updateHero } from './hero.js';
import {setCanopyFocus} from './tsl/canopy-sight.js';
import { greetHero,resetGreeting } from './hero-gesture.js';
import { FlightEffects } from './effects.js';
import { BianliangAudioSystem } from './bianliang-audio.js';
import { createBianliangPortal, createStandalonePortalPicker } from './bianliang/return-portal.js';
import { createRealmInscription } from './portal/cloud-flight.js';
import { clearGardenGate } from './bianliang/ward-floorplan.js';
import { cityGuide, streetVisits } from './bianliang/city-guide.js';
import { openAt as playhouseOpen, playhouses } from './bianliang/washe-plan.js';
import * as glyph from './play-glyphs.js';
import { wellLaneVisit } from './bianliang/corner-courts.js';
import { playLoongCall } from './loong-call.js';
import { createBianliangUIKit } from './bianliang-ui-kit.js';
import { createXianxiaTouringController, travelKeys } from './xianxia-touring-modes.js';
import { treadPatchAt } from './walkable-surfaces.js';
import { BianliangTimeSystem } from './bianliang-time-system.js';
import { createSongInteriorGuide } from './song-interior-guide.js';
import { createEventScope } from './lifecycle.js';
import { compileReporter } from './boot-display.js';
import { yieldToPaintFrame as nextPaint } from './world/build-sections.js';
import { createStreetWarmup,preparePooledContacts,updateSkinnedShowcaseActors } from './instanced-morph-pipeline.js';
import {
  createSongWebGPURenderer,
  createSongRenderPipeline,
  createSkyBaker,
  skyReflection,
  mountWebGPUBadge,
  registerActiveWebGPUContext,
  precompileObjectAsync,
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
const bootDetailEl = document.getElementById('bl-boot-detail');

function setBootProgress(pct, label, detail) {
  if (!bootEl) return;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  bootEl.setAttribute('aria-valuenow', String(clamped));
  if (bootFillEl) bootFillEl.style.width = `${clamped}%`;
  if (bootPctEl) bootPctEl.textContent = `${clamped}%`;
  if (bootStageEl) bootStageEl.textContent = label;
  if (bootDetailEl) bootDetailEl.textContent = detail;
  bootEl.setAttribute('aria-valuetext', `${label} ${clamped}%`);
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
    padding: max(2.8vh,env(safe-area-inset-top)) max(2.2vw,env(safe-area-inset-right)) 18px max(2.2vw,env(safe-area-inset-left));
    transition: opacity 0.55s ease;
  }
  .bl-hud.is-hidden-intro { opacity: 0; }
  #bl-market-talk { pointer-events:auto; border-radius:4px; padding:10px 18px; margin-bottom:24px;
    background:rgba(42,34,24,.92); color:#fff0ca; border:1px solid #b39764; letter-spacing:2px; }
  .bl-hud .partner-actions:not([hidden]) { display:flex; align-items:center; margin-bottom:20px; background:#251e17d9; border-block:1px solid #b397648c; }
  .partner-actions button { pointer-events:auto; border:0; background:none; color:#fff0ca; font:inherit; padding:10px clamp(7px,1.35vw,18px); cursor:pointer; }
  .partner-actions button:hover { color:#fff; background:#eddbab22; }
  .partner-actions kbd { color:#f0cd86; }
  .bl-hud .bl-toast { text-align:center; max-width:min(86vw,540px); line-height:1.6; border-radius:4px; }
  .bl-hud.is-hidden-intro * { pointer-events: none !important; }
  .bl-top {
    display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;
  }
  .bl-title-card {
    position: relative; isolation: isolate; min-width: 0;
    display: grid; grid-template-columns: auto minmax(0,1fr); gap: 4px 13px;
    align-items: center; text-shadow: 0 1px 3px #24150c, 0 2px 11px #27160ac9;
    color: #fff9e8;
  }
  .bl-title-card::before {
    content: ''; position: absolute; z-index: -1; inset: -30px -68px -29px -76px;
    background: radial-gradient(ellipse closest-side,#281b0ec2 8%,#291d127a 55%, transparent);
  }
  .bl-title-card .bl-seal {
    grid-row: 1/3; font: 18px/1.02 BianBrush, SimSun, serif;
    background: #943724; color: #ffebc4; padding: 3px 5px; border: 1px solid #fee0af;
    outline: 2px solid #943724; border-radius: 3px 2px; transform: rotate(-3deg); text-shadow: none;
  }
  .bl-title-card h1,.bl-title-card p { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .bl-title-card h1 { font: clamp(26px,2.05vw,37px)/1.1 BianBrush, SimSun, serif; letter-spacing: .06em; }
  .bl-title-card p { font: 12px/1.36 "Microsoft YaHei",sans-serif; color: #f8eccb; letter-spacing: .05em; }
  .bl-actions {
    display: flex; align-items: stretch; padding: 0 3px; pointer-events: auto; flex-shrink: 0;
    color: #fff5df; background: rgb(43 30 21 / 80%); border: 1px solid #f1d89d80; border-radius: 5px;
    box-shadow: 0 3px 16px #1b100e2e; backdrop-filter: blur(7px);
  }
  .bl-actions button {
    position: relative; background: none; color: inherit; border: 0; cursor: pointer;
    display: flex; justify-content: center; align-items: center; gap: 7px;
    font: 15px/1.2 'Microsoft YaHei','PingFang SC',sans-serif; letter-spacing: .055em;
    min-height: 44px; padding: 4px clamp(11px,1.12vw,20px);
  }
  .bl-actions button + button::before {
    content: ''; position: absolute; left: 0; width: 1px; top: 30%; bottom: 30%; background: #efd59b69;
  }
  .bl-actions :is(button:hover,[aria-expanded=true]) { color: #fff4c5; background: #f3da9124; }
  .bl-actions button:focus-visible { outline: 2px solid #ffdea5; outline-offset: -3px; }
  .bl-actions .scroll-icon { color: #eed29a; width: 20px; height: 20px; }
  #bl-walk-btn.is-active .scroll-icon:first-child,
  #bl-walk-btn:not(.is-active) .scroll-icon:nth-child(2) { display: none; }
  body:not(.show-performance) #song-webgpu-badge { display: none !important; }
  @media (max-width: 660px) {
    .bl-hud { padding: max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 12px max(12px,env(safe-area-inset-left)); }
    .bl-top { gap: 8px; }
    .bl-title-card { column-gap: 8px; }
    .bl-title-card h1 { font-size: 22px; }
    .bl-actions button { min-width: 44px; padding-inline: 8px; font-size: 14px; }
    .bl-actions .scroll-icon { display: none; }
    .bl-title-card p { font-size: 11px; }
    .bl-title-card #bl-loc-sub {
      position: absolute; left: 0; top: calc(100% + 7px); max-width: calc(100vw - 24px);
    }
  }
  @media (max-width: 370px) {
    .bl-title-card .bl-seal { display: none; }
    .bl-title-card { grid-template-columns: minmax(0,1fr); }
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
  dialog.bl-pause-card { margin: auto; }
  dialog.bl-pause-card:not([open]) { display: none; }
  dialog.bl-pause-card::backdrop { background: rgba(16, 27, 35, 0.5); }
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
`;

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
  { id:'clear', name: '晴空轻风', fogMul: 1.0, wind: WIND_BY_SKY.clear, rain: 0.0, sunMul: 1.0, windTag: '1级风' },
  { id:'windy', name: '长风万里', fogMul: 1.05, wind: WIND_BY_SKY.windy, rain: 0.0, sunMul: 0.96, windTag: '5级劲风' },
  { id:'mist', name: '烟岚微雾', fogMul: 1.65, wind: WIND_BY_SKY.mist, rain: 0.0, sunMul: 0.86, windTag: '1级风' },
  { id:'cloud', name:'汴河云雾', fogMul:3.31, wind:WIND_BY_SKY.cloud, rain:0, sunMul:.61, windTag:'1级风', cloud:1 },
  { id:'snow', name:'汴京雪天', fogMul:5.09, wind:WIND_BY_SKY.snow, rain:0, sunMul:.416, windTag:'1级风', snow:1 },
  { id:'global-light', name: '汴京烟雨', fogMul: 1.95, wind: WIND_BY_SKY['global-light'], rain: 0.56, sunMul: 0.68, windTag: '2级微风' },
  { id:'global-heavy', name: '汴河骤雨', fogMul: 2.35, wind: WIND_BY_SKY['global-heavy'], rain: 1.0, sunMul: 0.48, windTag: '4级清风' },
];

async function initBianliangRealm() {
  let realmDisposed = false;
  let inFlightWarmup = null;
  let streetWarmup = null;
  let disposeGpuTimer = null;
  let rafId = 0;
  let activeRenderer = null;
  let activePipeline = null;
  let activeScene = null;
  let visibility = null;
  let terrainLOD=null;
  let activeUiKit = null;
  let activeInteriorGuide = null;
  let envRT = null;
  let skyBaker = null;
  let woods = null;

  const finishGpuDispose = () => {
    if (disposeGpuTimer) { clearTimeout(disposeGpuTimer); disposeGpuTimer = null; }
    try {
      visibility?.dispose();
      visibility = null;
      terrainLOD?.dispose();
      terrainLOD=null;
      woods?.dispose();
      woods = null;
      streetWarmup?.dispose();
      streetWarmup = null;
      skyBaker?.dispose();
      skyBaker = null;
      if (envRT) { envRT.dispose(); envRT = null; }
      if (activeScene) {
        activeScene.environment = null;
        activeScene.environmentNode = null;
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
    setBootProgress(3, '展卷入京', '正在准备城郭与水岸的纹理');
    await nextPaint();
    if (realmDisposed) return;
  }

  const { renderer, backendLabel, gpu } = await createSongWebGPURenderer({
    antialias: true,
    powerPreference: 'high-performance',
    maxPixelRatio: isPreview ? 1.5 : 1.25,
    denseComposite: !isPreview,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.08,
    shadowMapEnabled: true,
    shadowMapType: THREE.PCFShadowMap,
  });
  activeRenderer = renderer;
  if (!realmDisposed && !isPreview) await Promise.all([prepareSurfaceMaps(renderer,'capital'),prepareOutdoor(renderer,'capital')]);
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
  const reflections=skyReflection(scene);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / Math.max(1, innerHeight), isPreview ? 18 : 0.22, 6800);
  if (!isPreview) registerActiveWebGPUContext(renderer, scene, camera);
  const postProcessing = Boolean(!isPreview && !gpu?.isIntegrated && !gpu?.isSoftware && renderer.backend?.isWebGPUBackend);
  const pipeline = createSongRenderPipeline(renderer, scene, camera, {
    bloomStrength: 0.20,
    bloomRadius: 0.42,
    bloomThreshold: 0.88,
    available: postProcessing,
    enabled: postProcessing,
  });
  activePipeline = pipeline;
  const skySystem = createBianliangSkySystem(scene);
  skyBaker = createSkyBaker(renderer, skySystem.material);
  const windRibbons = createWindGustRibbons(scene);
  const rainSystem = createRainfall(scene,{dropCount:4200,name:'bianliang-rain-streaks'});

  // 温润天光与暖石地反光，杜绝阴面城墙与屋檐死黑！
  const hemiLight = new THREE.HemisphereLight(0xdceeff, 0x847a66, 0.88);
  scene.add(hemiLight);

  const SHADOW_HALF = isPreview ? 1150 : 58;
  const SHADOW_MAP_SIZE = 2048;
  const SHADOW_TEXEL = (SHADOW_HALF * 2) / SHADOW_MAP_SIZE;
  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
  sunLight.position.set(860, 1180, 740);
  sunLight.castShadow = true;
  sunLight.shadow.camera.layers.enable(29); // Low-poly shop silhouettes, invisible to the player.
  sunLight.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sunLight.shadow.radius = isPreview ? 1.5 : 1.86;
  sunLight.shadow.camera.left = -SHADOW_HALF;
  sunLight.shadow.camera.right = SHADOW_HALF;
  sunLight.shadow.camera.top = SHADOW_HALF;
  sunLight.shadow.camera.bottom = -SHADOW_HALF;
  sunLight.shadow.camera.near = isPreview ? 80 : 20;
  sunLight.shadow.camera.far = isPreview ? 4200 : 760;
  sunLight.shadow.normalBias = isPreview ? 0.35 : 0.023;
  sunLight.shadow.bias = isPreview ? -0.00025 : -0.000055;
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

  const build = bianliangSteps(scene, {
    previewMode:isPreview,planarReflection:!isPreview&&!!gpu?.isDiscrete,
  });
  let step = build.next();
  while (!step.done) {
    if (!isPreview) {
      const { percent, label, detail } = step.value;
      setBootProgress(percent, label, detail);
      await nextPaint();
      if (realmDisposed) return;
    }
    step = build.next();
  }
  const world = step.value;
  if(!isPreview){
    // The outer ranges share one vertex grid. Preserve the capital,
    // gardens and all cut shorelines down to the original survey points.
    const terrain=world.root.getObjectByName('bianliang-terrain');
    if(terrain)world.terrainLOD=terrainLOD=createTerrainLOD(terrain.children,{protectedHalf:1540});
    const land=capitalLand(world);
    land.colliders=world.colliders;
    land.horizon=(root,index,map)=>capitalForest(root,index,map,world.skyUniforms);
    woods=createWoodlandBelt(world.root,land,'./assets/woodlands/capital.bin');
    world.woods=woods;
  }

  if (!isPreview) {
    setBootProgress(63, '水天相映', '正在铺陈天光与水色');
    await nextPaint();
    if (realmDisposed) return;
  }

  const timeSystem = new BianliangTimeSystem({ timeline: isPreview ? null : worldTime() });
  let weatherIndex = 0, autoSky = !isPreview, lastWatch;
  let transitionTime = 0;
  const climate = {...WEATHER_PRESETS[0],cloud:0,snow:0};
  const skyGrey = new THREE.Color(0xbdcfd8);
  let qualityIdx = (gpu?.isIntegrated || gpu?.isSoftware) ? 1 : 0;
  let lastEnvHour = -99;
  let lastClockHudText = '';
  let atmoSyncAccum = 0;

  // WebGPU P0 性能铁律：scene.background 与 scene.fog 必须仅创建一次并原地修改，严禁每帧 new THREE.FogExp2() 触发全城 WGSL 管线重建！
  scene.background = new THREE.Color(0x9fc2cc);
  scene.fog = new THREE.FogExp2(0xb6d0d4, 0.00018);

  function applyAtmosphere(immediateWind = false, forceEnvBake = false) {
    const tp = timeSystem.sampleAtmosphere();
    const wp = climate;
    scene.background.setHex(tp.sky);
    scene.fog.color.setHex(tp.fog);
    skyGrey.setHex(0xbdcfd8).multiplyScalar(THREE.MathUtils.clamp(1-tp.night*.966,.025,1));
    scene.fog.color.lerp(skyGrey,wp.snow*.75+wp.cloud*.41);
    scene.fog.density = tp.fogDensity * wp.fogMul;
    sunLight.color.setHex(tp.sunColor);
    const clearDay = (1 - tp.night) * wp.sunMul;
    sunLight.intensity = tp.sunInt * wp.sunMul * (1 + .17 * clearDay);
    refreshSunBasis(tp.sunPos);
    if (isPreview) {
      sunLight.position.set(...tp.sunPos);
      sunLight.target.position.set(0, 0, 0);
      sunLight.target.updateMatrixWorld();
    }
    hemiLight.intensity = tp.hemiInt * (0.88 + 0.12 * wp.sunMul) * (1 - .19 * clearDay);
    renderer.toneMappingExposure = tp.exposure;
    if (immediateWind) {
      updateGlobalWind(0, { targetStrength: wp.wind, rainIntensity: wp.rain, immediate: true });
    }
    skySystem.applyPreset({
      skyTop: tp.skyTop,
      moonAngle: tp.moonAngle,
      skyHorizon: tp.skyHorizon,
      sunColor: tp.sunColor,
      sunPos: tp.sunPos,
      night: tp.night,
      cloudTint: wp.rain > .3 || wp.snow > .3 ? 0x8ea0aa : tp.cloudTint,
      cloudOpacity: Math.min(.86, tp.cloudOpacity*(1+(1-wp.sunMul)*.549)),
    });
    pipeline.setBloom({
      strength: .042 + tp.night * .184,
      radius: .40 + tp.night * .09,
      threshold: 1.57 - tp.night * .61,
    });
    const hourDiff = Math.min(
      Math.abs(timeSystem.hour - lastEnvHour),
      24 - Math.abs(timeSystem.hour - lastEnvHour),
    );
    if (forceEnvBake || lastEnvHour < 0 || hourDiff >= 2.5) {
      const nextEnv = skyBaker.bake({ renderTarget: envRT });
      if (nextEnv) {
        if (envRT && envRT !== nextEnv) envRT.dispose();
        envRT = nextEnv;
        reflections.setMap(envRT.texture);
        lastEnvHour = timeSystem.hour;
      }
    }
    reflections.strength.value = (0.50 - tp.night * 0.20 - .105 * clearDay) * (0.85 + 0.15 * wp.sunMul);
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
  const atmosphere = createAtmosphere(scene,sim);
  sim.setOverdriveUnlocked(true);
  sim.state.player.position = [...BIANLIANG_SPEC.startPosition];
  sim.state.player.yaw = BIANLIANG_SPEC.startYaw;
  sim.state.player.pitch = -0.06;

  setBootProgress(64, '御剑入城', '正在准备衣袂、剑光与传送阵');
  await nextPaint();
  if (realmDisposed) return;
  const heroPlayer = createHero();
  scene.add(heroPlayer);
  const portal = createBianliangPortal({
    scene, position: world.returnPortal, onEnter: openMainTeleportPicker,
    onInscription: createRealmInscription(document.body, renderer.backend?.device, events.signal),
    onComplete(targetId) {
      if (isEmbedded) {
        window.parent.postMessage({ type: 'complete-realm-teleport', targetId }, location.origin);
      } else {
        location.href = targetId === 'bianliang' ? './index.html' : './index.html?arrival=' + encodeURIComponent(targetId);
      }
    },
  });
  const picker = isEmbedded ? null : createStandalonePortalPicker(startPortalDeparture, events.signal);

  // 御剑气流丝带、速度/高度自适应护体罡气罩、破空气浪环与贴水破浪 V-Wake 飞沫特效（与千里江山原生一致！）
  setBootProgress(66, '御剑入城', '正在准备御剑与游街视角');
  await nextPaint();
  if (realmDisposed) return;
  const effects = new FlightEffects(scene, world.groundAt);

  // HUD DOM 构建
  const hudEl = document.createElement('div');
  hudEl.className = 'bl-hud is-hidden-intro';
  hudEl.innerHTML = `
    <div class="bl-top">
      <div class="bl-title-card">
        <span class="bl-seal" aria-hidden="true">汴<br>京</span>
        <h1 id="bl-location">东京开封府</h1>
        <button class="teleport-prompt-btn" id="bl-gate-link" type="button" aria-haspopup="dialog" aria-keyshortcuts="G" hidden>再选去处 <kbd aria-hidden="true">G</kbd></button>
        <p id="bl-loc-sub">宣德门 · 御街</p>
      </div>
      <nav class="bl-actions" aria-label="游览菜单">
        <button id="bl-map-btn" title="东京城坊舆图（Tab）" aria-keyshortcuts="Tab">${glyph.map}舆图</button>
        <button id="bl-walk-btn" title="漫步或御剑（F）" aria-keyshortcuts="F">${glyph.walk}${glyph.air}<span>漫步</span></button>
        <button id="bl-pause-btn" title="暂停并打开东京游录（Esc）" aria-keyshortcuts="Escape" aria-haspopup="dialog">${glyph.menu}菜单</button>
      </nav>
    </div>
    <div class="bl-bottom">
      <div class="bl-toast" id="bl-toast"></div>
      <button id="bl-market-talk" type="button" hidden></button>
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
  const guide=cityGuide(pauseEl,events.signal,WEATHER_PRESETS);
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
  const weatherMenu = document.getElementById('bl-weather-btn');
  const locSubEl = document.getElementById('bl-loc-sub');
  const toastEl = document.getElementById('bl-toast');
  const gateLink = document.getElementById('bl-gate-link');
  const cinematicCenterEl = document.getElementById('bl-cinematic-center');

  // 实时空间程序化 WebAudio 声景系统（风啸/剑鸣/古刹钟声/市井丝竹/四河水声/金明池战鼓/步履声）
  const audio = new BianliangAudioSystem();
  const talk = document.getElementById('bl-market-talk');
  const performanceBtn=document.getElementById('bl-performance-btn');
  const placeEl=document.getElementById('bl-location');
  function setPerformance(on){
    document.body.classList.toggle('show-performance',on);
    performanceBtn.setAttribute('aria-pressed',String(on));
    performanceBtn.querySelector('span').textContent=on?'开':'关';
  }
  try{setPerformance(localStorage.getItem('qianli-performance')==='1');}catch{setPerformance(false);}
  performanceBtn.addEventListener('click',()=>{
    const on=!document.body.classList.contains('show-performance');
    setPerformance(on);
    try{localStorage.setItem('qianli-performance',on?'1':'0');}catch{ /* Session only. */ }
  },{signal:events.signal});
  function tradeSound(stall) {
    const dir = camera.getWorldDirection(new THREE.Vector3());
    audio.marketExchange(stall, sim.state.player, Math.atan2(dir.x, -dir.z));
  }
  world.eastMarket?.setSound(tradeSound);
  world.vendors?.setSound(tradeSound);
  const facingDrum=new THREE.Vector3();
  function soundDrum(x,y,z,hand,level){
    if(paused||!audio.unlocked||audio.muted)return;
    const dir=camera.getWorldDirection(facingDrum);
    audio.stageDrum(x,y,z,hand,level,sim.state.player,Math.atan2(dir.x,-dir.z));
  }
  world.theatres?.setSound(soundDrum);
  world.palaceStaff?.watch?.setSound(soundDrum);
  world.ensemble?.setSound((x,y,z,kind,frequency,level)=>{
    if(paused||!audio.unlocked||audio.muted)return;
    const dir=camera.getWorldDirection(facingDrum);
    audio.ritualNote(x,y,z,kind,frequency,level,sim.state.player,Math.atan2(dir.x,-dir.z));
  });
  function courtNote(x,y,z,kind,hz,force,duration){
    if(paused||!audio.unlocked||audio.muted)return;
    const dir=camera.getWorldDirection(facingDrum);
    audio.courtNote(x,y,z,kind,hz,force,duration,sim.state.player,Math.atan2(dir.x,-dir.z));
  }
  world.palaceStaff?.band?.setSound(courtNote);
  world.palaceStaff?.plays?.setSound(courtNote);
  world.palaceStaff?.shops?.trio.setSound(courtNote);
  world.palaceStaff?.listeners?.setSound(courtNote);
  world.palaceStaff?.games.setSound((x,y,z,bowl,index)=>{
    if(paused||!audio.unlocked||audio.muted)return;
    const dir=camera.getWorldDirection(facingDrum);
    audio.goStone(x,y,z,bowl,index,sim.state.player,Math.atan2(dir.x,-dir.z));
  });
  world.palaceStaff?.inn?.setSound((x,y,z,hz,force)=>{
    if(paused||!audio.unlocked||audio.muted)return;
    const dir=camera.getWorldDirection(facingDrum);
    audio.qinString(x,y,z,hz,force,sim.state.player,Math.atan2(dir.x,-dir.z));
  });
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
    surfaceYAt: (x, z, foot) => (typeof world.surfaceYAt === 'function' ? world.surfaceYAt(x, z, foot) : world.groundAt(x, z)),
    treadPatchAt,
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
      if (walkLabelEl) walkLabelEl.textContent = info.mode === 'walk' ? '御剑' : '漫步';
      walkBtnEl?.classList.toggle('is-active', info.mode === 'walk');
      carriageBtnEl?.classList.toggle('is-active', info.mode === 'carriage');
      if (carriageBtnEl) carriageBtnEl.querySelector('strong').textContent = info.mode === 'carriage' ? '下车' : '乘车';
      boatBtnEl?.classList.toggle('is-active', info.mode === 'boat');
      if (boatBtnEl) boatBtnEl.querySelector('strong').textContent = info.mode === 'boat' ? '收舟' : '泛舟';
      if (camLabelEl) camLabelEl.textContent = cameraModeName(cameraMode);
    },
    flightKeyHint: 'F',
  });
  const companionLight={};
  const companion=createCompanion({
    prepare:precompileObjectAsync,
    scene,sim,touring,signal:events.signal,notify:showToast,away:'bianliang',
    world:{player:heroPlayer,surfaceYAt:(x,z,h)=>world.surfaceYAt(x,z,h),actorGround:companionLight},
  });
  const updatePartnerActions=companionActions(talk.parentNode,companion,events.signal,code=>{
    if(paused||portal.active||uiKit.isMapOpen||uiKit.isPhotoOpen||interiorGuide.isPanelOpen)return;
    audio.unlock();
    if(code==='KeyZ')companion.hug();
    else if(code==='KeyX'&&!companion.embracing)greetShop();
    else companion.interact(code==='KeyY');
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
    { key: 'high', label: '高', pixelRatio: 1.25, shadows: true, shadowSize: 1024, far: 6800 },
    { key: 'medium', label: '流畅', pixelRatio: 1.0, shadows: true, shadowSize: 1024, far: 5740 },
    { key: 'low', label: '极速', pixelRatio: 0.85, shadows: false, shadowSize: 512, far: 4970 },
  ];
  const nativePixels=displayOptions(location.search).native && gpu.isDiscrete;
  function applyQuality(idx, notify = false) {
    qualityIdx = ((idx % QUALITY_PRESETS.length) + QUALITY_PRESETS.length) % QUALITY_PRESETS.length;
    const qp = QUALITY_PRESETS[qualityIdx];
    world.riverMirror?.enable(qualityIdx===0);
    world.canalMirror?.enable(qualityIdx===0);
    renderer.setPixelRatio(renderRatio(window.devicePixelRatio||1,qp.pixelRatio,nativePixels&&qualityIdx===0));
    renderer.shadowMap.enabled = qp.shadows;
    sunLight.castShadow = qp.shadows;
    if (qp.shadows) sunLight.shadow.needsUpdate = true;
    pipeline.setEnabled(postProcessing && qualityIdx === 0);
    if (qp.shadows && sunLight.shadow.mapSize.x !== qp.shadowSize) {
      sunLight.shadow.mapSize.set(qp.shadowSize, qp.shadowSize);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
    camera.far = qp.far;
    camera.updateProjectionMatrix();
    if (qualityLabelEl) qualityLabelEl.textContent = nativePixels&&qualityIdx===0?'高 · 原生':qp.label;
    if (notify) showToast(`渲染画质 · ${qp.label}档`, 2.0);
  }
  function cycleQuality() { applyQuality(qualityIdx + 1, true); }
  if (qualityIdx !== 0) applyQuality(qualityIdx, false);
  else if(nativePixels&&qualityLabelEl)qualityLabelEl.textContent='高 · 原生';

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
    const viewMode = companion.viewMode(cameraMode);
    const p = sim.state.player;
    const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const tCam = touring.getCameraParams(viewMode);
    const effPitch = safePitch(p.pitch);
    const cosP = Math.cos(effPitch);
    camera.up.set(0, 1, 0);
    if (viewMode === 'first' && !orbit.active) {
      const eyeFwd = tCam?.eyeOffsetFwd ?? (companion.joined?1.148:.22);
      const eyeY = p.position[1] + (tCam?.eyeHeight ?? 1.66);
      const eyeSide=tCam?.eyeSide??0;
      camera.position.set(p.position[0]+fx*eyeFwd-fz*eyeSide,eyeY,p.position[2]+fz*eyeFwd+fx*eyeSide);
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
    world.eastMarket?.resolveCamera(p.position,camera.position,touring.mode,viewMode);
    if(touring.isWalking&&viewMode!=='aerial')clearGardenGate(world.lots,p.position,camera.position);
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
  const stalls = {
    tea: ['讨碗茶', '茶博士', '茶刚点好。慢些喝，别把盏里的雪沫吹散了。', '这水是街心石井打的。挑水人天没亮就来了。'],
    food: ['问蒸笼', '蒸饼娘子', '这一屉才揭盖。趁热掰开，当心馅儿烫。', '等那边茶铺的伙计来，我还得留两个给他。'],
    cloth: ['看绸料', '布商', '往亮处挪一步。瞧，这匹绢斜着看才显出水纹。', '河上来的青绢，晨间才卸下船。'],
    fruit: ['尝鲜果', '果贩', '挑筐边这一颗，日头晒得足，甜。', '这筐小的给东头听戏的孩子留着。'],
  };
  const visits = new Map();
  function stallInReach() {
    if (paused || introActive || !touring.isWalking || uiKit.isMapOpen || uiKit.isPhotoOpen ||
        uiKit.isUIHidden || interiorGuide.isPanelOpen) return null;
    return world.eastMarket?.nearby(sim.state.player.position)
      ?? world.harbor?.life.nearby(sim.state.player) ?? world.courts?.life?.nearby(sim.state.player)
      ?? world.palaceStaff?.nearby(sim.state.player)
      ?? world.vendors?.nearby(sim.state.player)
      ?? world.fieldCrew?.nearby(sim.state.player)
      ?? world.theatres?.nearby(sim.state.player);
  }
  function greetShop() {
    const s = stallInReach();
    if(!s&&companion.interact(false))return;
    if(s?.respond){s.respond(showToast);return;}
    if (!s || !world.eastMarket.greet(s.index)) return;
    const count = visits.get(s.index) || 0;
    visits.set(s.index,count+1);
    const [,person,first,second] = stalls[s.kind];
    showToast(person+'　「'+(count%2 ? second : first)+'」', 4.5);
  }
  talk.addEventListener('click', () => { audio.unlock(); greetShop(); }, { signal:events.signal });
  let watchParty = null;
  function leaveProcession(){
    if(!watchParty)return;
    watchParty=null;
    snapCameraNow();
  }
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
    leaveProcession();
    resetGreeting(heroPlayer);
    paused = false;
    guide.sync(false);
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
    pauseEl.classList.toggle('open',paused);
    guide.sync(paused);
    keys.clear();
    pointer.x = pointer.y = 0;
    if (paused) { endOrbitDrag(); endSteerDrag(); }
  }
  function cycleCameraMode() {
    leaveProcession();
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
    const speed = timeSystem.getTimeScaleLabel();
    if (clockLabelEl && clockLabelEl.textContent !== speed) clockLabelEl.textContent = speed;
    const txt = `${snap.calendar.dateLabel}·${snap.subName} ${snap.clockStr}`;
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
    showToast(`${snap.calendar.dateLabel} ${snap.subName}（${kf.name}）· ${kf.toast}`, 3.4);
  }
  function cycleTimeFlowSpeed() {
    timeSystem.cycleTimeScale();
    const lbl = timeSystem.getTimeScaleLabel();
    if (clockLabelEl) clockLabelEl.textContent = lbl;
    showToast(`大宋十二时辰 · ${lbl}模式 (K)`, 2.2);
  }
  function followSky(stamp, immediate = false) {
    const watch = weatherWatch(stamp);
    if (!autoSky || watch === lastWatch) return;
    lastWatch = watch;
    setWeather('auto',{immediate,stamp,silent:true});
  }
  function setWeather(id,{immediate=false,stamp,silent=false}={}) {
    const next = id === 'auto' ? weatherAt(stamp ?? timeSystem.getSnapshot(), true) : id;
    const i = WEATHER_PRESETS.findIndex(p=>p.id===next);
    if (i < 0) return;
    autoSky = id === 'auto';
    const wp = WEATHER_PRESETS[i];
    weatherMenu.value = id;
    if (silent && weatherIndex === i && !immediate) return;
    weatherIndex = i;
    climate.id = wp.id;
    climate.wind = wp.wind;
    climate.name = wp.name;
    climate.windTag = wp.windTag;
    transitionTime = immediate ? 0 : 9;
    if (immediate) {
      for (const key of ['cloud','snow','rain','sunMul','fogMul']) climate[key] = wp[key] ?? 0;
      atmosphere.change(wp,0,true);
      applyAtmosphere(false);
      updateGlobalWind(0,{targetStrength:wp.wind,rainIntensity:wp.rain,immediate:true});
    }
    if (!silent) showToast(autoSky ? '天象随四时流转' : `天象风候 · ${wp.name}（${wp.windTag}）`,2.6);
  }

  function cycleWeather() {
    setWeather(WEATHER_PRESETS[(weatherIndex+1)%WEATHER_PRESETS.length].id);
  }
  function exitToMainWorld() {
    if (isEmbedded) {
      window.parent.postMessage({ type: 'exit-bianliang-realm' }, '*');
    } else {
      window.location.href = './index.html';
    }
  }
  function openMainTeleportPicker() {
    leaveProcession();
    if (portal.active || picker?.open) return;
    if(paused)setPaused(false);
    audio.unlock();
    keys.clear();
    pointer.x = pointer.y = 0;
    endOrbitDrag();
    endSteerDrag();
    sim.forwardSpeed = 0;
    sim.state.player.velocity = [0, 0, 0];
    if (isEmbedded) {
      window.parent.postMessage({ type: 'open-realm-teleport-picker', realmId: 'bianliang' }, location.origin);
    } else {
      picker.showModal();
    }
  }
  function startPortalDeparture(targetId) {
    if (!portal.start(targetId)) return;
    if (uiKit.isMapOpen) uiKit.setMapOpen(false);
    if (uiKit.isPhotoOpen) uiKit.setPhotoOpen(false);
    if (interiorGuide.isPanelOpen) interiorGuide.closePanel();
    const [x, y, z] = world.returnPortal;
    teleportLocal([x, y + 1.55, z], 0, '宣德门 · 乾坤金阵', 0);
    hudEl.classList.add('is-hidden-intro');
    audio.unlock();
    playLoongCall(audio);
  }
  function teleportLocal(pos, yaw, label, pitch = -0.08) {
    watchParty=null;
    resetGreeting(heroPlayer);
    if (touring.mode !== 'flight') touring.setMode('flight', { silent: true, relocate: true });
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
      resetGreeting(heroPlayer);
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
  carriageBtnEl.addEventListener('click', () => { audio.unlock(); setPaused(false); toggleCarriageMode(); }, { signal: events.signal });
  boatBtnEl.addEventListener('click', () => { audio.unlock(); setPaused(false); toggleBoatingMode(); }, { signal: events.signal });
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
  weatherMenu.addEventListener('change',()=>{setWeather(weatherMenu.value);weatherMenu.blur();},{signal:events.signal});
  document.getElementById('bl-teleport-btn').addEventListener('click', openMainTeleportPicker, { signal: events.signal });
  document.getElementById('bl-pause-btn').addEventListener('click', e => { e.stopPropagation(); setPaused(!paused); }, { signal: events.signal });
  document.getElementById('bl-resume-btn').addEventListener('click', () => setPaused(false), { signal: events.signal });
  document.getElementById('bl-pause-return').addEventListener('click', exitToMainWorld, { signal: events.signal });
  document.getElementById('bl-skip-intro-btn').addEventListener('click', () => finishOpeningIntro(), { signal: events.signal });
  document.getElementById('bl-replay-intro').addEventListener('click', () => startOpeningIntro(), { signal: events.signal });
  gateLink.addEventListener('click', openMainTeleportPicker, { signal: events.signal });
  document.getElementById('bl-jump-portal').addEventListener('click', () => {
    const [x, y, z] = world.returnPortal;
    teleportLocal([x, y + 2, z + 38], 0, '宣德门 · 按 W 飞入金阵', 0);
  }, { signal: events.signal });
  // Start inside the flight ceiling, looking along the river towards the palace.
  document.getElementById('bl-jump-fourrivers').addEventListener('click', () => {
    teleportLocal([319,493,1036],-.443,'四河贯都 · 汴河、州桥与宫城',-.585);
  }, {signal:events.signal});
  document.getElementById('bl-jump-market').addEventListener('click', () => teleportLocal([0, 15, 530], 0, '州桥夜市彩棚食肆与十里御街御廊', -0.10), { signal: events.signal });
  function visitEastMarket() {
    teleportLocal([105, 3.1, 611], .85, '州桥东市', -.06);
    touring.setMode('walk', {silent:true});
    measureTopHud();
    snapCameraNow();
    showToast(world.eastMarket.stats.open ? '州桥东市　站定按 Y 招手，走到摊前按 X 搭话' : '东市已收摊　按 N 切换时辰', 4);
  }
  document.getElementById('bl-jump-commercial-street').addEventListener('click', () => {
    audio.unlock();
    visitEastMarket();
  }, { signal: events.signal });
  document.getElementById('bl-jump-quay').addEventListener('click',()=>{
    audio.unlock();
    if(!world.harbor)return;
    const {point,yaw}=world.harbor.arrival;
    teleportLocal(point,yaw,'州桥水埠',-.221);
    touring.setMode('walk',{silent:true});
    measureTopHud();
    snapCameraNow();
    showToast('州桥水埠　沿石阶下行，过跳板登船。走近船家按 X 搭话。',4);
  },{signal:events.signal});
  document.getElementById('bl-jump-well').addEventListener('click',()=>{
    audio.unlock();
    const visit=wellLaneVisit(world.courts.sites);
    if(!visit){showToast('这条井巷暂时无法前往。',3);return;}
    const {x,z,yaw,site}=visit;
    teleportLocal([x,world.surfaceYAt(x,z),z],yaw,'银杏井巷',-.041);
    touring.setMode('walk',{silent:true});
    measureTopHud();
    snapCameraNow();
    const hour=timeSystem.getSnapshot().hour;
    const open=world.courts.life?.workingHours(site,hour);
    showToast(!open?'银杏井巷　井边已经歇了，按 N 换到白日再来。':
      '银杏井巷　从树下往里走，右手边就是井台。按 X 搭话或 Y 招手。',4.8);
  },{signal:events.signal});
  for(const [key,x,z,yaw,pitch] of streetVisits){
    const button=document.getElementById('bl-jump-'+key);
    button.addEventListener('click',()=>{
      audio.unlock();
      const title=button.querySelector('span').textContent;
      teleportLocal([x,world.surfaceYAt(x,z),z],yaw,title,pitch);
      touring.setMode('walk',{silent:true});
      measureTopHud();
      snapCameraNow();
      if(key==='story'){
        const hour=timeSystem.getSnapshot().hour;
        const open=world.theatres?.isPlaying(x,z,hour);
        showToast(open?'汴水清音　顺着过道往前走，按 X 听书。':
          '汴水清音　戏台歇场了，按 N 换到白天再来。',4.16);
      }else if(key==='washe'){
        const playing=playhouseOpen(playhouses[0],timeSystem.getSnapshot().hour);
        showToast(playing?'桑家瓦子　百戏台正在演抛丸，沿看席中间往前走。':
          '桑家瓦子　百戏台已经歇场，按 N 换到白天看抛丸。',4.16);
      }else showToast(title+'　'+button.querySelector('small').textContent,3.34);
    },{signal:events.signal});
  }
  document.getElementById('bl-jump-procession').addEventListener('click', () => {
    const snapBefore = timeSystem.getSnapshot();
    if (snapBefore.nightFactor >= 0.45 || snapBefore.hour < 8.0 || snapBefore.hour >= 17.0) {
      timeSystem.jumpToKeyframe(1); // 切至辰巳晴翠 08:30
      applyAtmosphere(false, true);
      syncClockHud(timeSystem.getSnapshot());
    }
    const party=world.imperialProcession;
    party.summonNearZhouqiao(timeSystem.getSnapshot());
    lastAnnouncedOutingId=party.state.outingId;
    const x=8.49,z=486.5;
    teleportLocal([x,world.surfaceYAt(x,z)+1.67,z],-1.14,'州桥观礼 · 御驾出巡',-.044);
    if(cameraMode==='follow'){
      watchParty=processionView(party,camera);
      if(watchParty)showToast('州桥观礼　·　移动或拖动可返回随行视角',2.8);
    }
  }, { signal: events.signal });
  document.getElementById('bl-jump-palace').addEventListener('click', () => teleportLocal([15, 15, 201], -0.194, '北宋宫城 · 宣德门五门禁军与大庆殿', -.061), { signal: events.signal });
  document.getElementById('bl-jump-daqing').addEventListener('click', () => teleportLocal([24, 17, 46], -0.36, '大庆殿三层青白石须弥座勾栏与三出陛', -0.10), { signal: events.signal });
  document.getElementById('bl-jump-ironlake').addEventListener('click', () => teleportLocal([540, 56, -910], 0.55, '东北外城 · 开宝寺十三层琉璃铁塔与五丈河', -0.10), { signal: events.signal });
  document.getElementById('bl-jump-genyue').addEventListener('click', () => teleportLocal([171, 64, -538], .906, '大内后苑 · 延福宫 · 景龙门复道与东北艮岳', -.243), { signal: events.signal });
  document.getElementById('bl-jump-fanlou').addEventListener('click', () => teleportLocal([335, 26, -62], 0, '东华门外景明坊 · 樊楼五阁与竹木彩楼欢门', -0.14), { signal: events.signal });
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
  document.getElementById('bl-jump-lanterns').addEventListener('click', () => {
    timeSystem.jumpToKeyframe(4);
    applyAtmosphere(false, true);
    syncClockHud(timeSystem.getSnapshot());
    teleportLocal([-86, 6.8, 448], 1.71, '汴河观灯', .04);
    measureTopHud();
  }, { signal: events.signal });

  // 键盘与鼠标事件（100% 同步千里江山丝滑手感：零鼠标锁定冲突 + 中键 360° 环绕 + Tab 舆图 + F 漫步踏水 + B 泛舟 + O 取景 + U 隐藏 UI + M 静音！）
  addEventListener('keydown', e => {
    if (portal.active || picker?.open) return;
    if (e.target === weatherMenu && e.code !== 'Escape') return;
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
    if(!paused||e.code==='KeyF')leaveProcession();
    if (e.code === 'KeyF' && paused) { setPaused(false); toggleWalkingMode(); return; }
    if (paused || uiKit.isPhotoOpen || interiorGuide.isPanelOpen) return;
    if (e.code === 'KeyL'&&!uiKit.isMapOpen&&!e.ctrlKey&&!e.altKey&&!e.metaKey) { companion.toggle(); return; }
    if (e.code === 'KeyZ'&&!uiKit.isMapOpen&&!e.ctrlKey&&!e.altKey&&!e.metaKey){companion.hug();return;}
    if (e.code === 'KeyX') {
      if(companion.embracing)companion.interact(false);
      else greetShop();
      return;
    }
    if (e.code === 'KeyY' && !uiKit.isMapOpen) {
      if(companion.interact(true))return;
      greetHero(heroPlayer, showToast).then(started => {
        if (started && !paused && !portal.active && !picker?.open && touring.isWalking) {
          if(!world.harbor?.life.answerWave(sim.state.player,showToast)&&
             !world.courts?.life?.answerWave(sim.state.player,showToast)&&
             !world.palaceStaff?.answerWave(sim.state.player,showToast)&&
             !world.vendors?.answerWave(sim.state.player,showToast)&&
             !world.fieldCrew?.answerWave(sim.state.player,showToast)&&
             !world.theatres?.answerWave(sim.state.player,showToast))
            world.eastMarket?.answerWave(sim.state.player, camera, showToast);
        }
      });
      return;
    }
    if (e.code === 'KeyF') { toggleWalkingMode(); return; }
    if (e.code === 'KeyC') { toggleCarriageMode(); return; }
    if (e.code === 'KeyB') { toggleBoatingMode(); return; }
    if (e.code === 'Space' && (touring.isBoating || touring.isCarriage)) { touring.toggleAutoCruise(); return; }
    if (e.code === 'KeyV') { cycleCameraMode(); snapCameraNow(); return; }
    if (e.code === 'KeyN') { if (e.shiftKey) cycleTimeFlowSpeed(); else cycleTimeOfDay(); return; }
    if (e.code === 'KeyK') { cycleTimeFlowSpeed(); return; }
    if (e.code === 'KeyT') { cycleWeather(); return; }
    if (e.code === 'KeyW') { endOrbitDrag(); orbit.active = false; pointer.x = pointer.y = 0; }
    keys.add(e.code);
  }, { signal: events.signal });
  addEventListener('keyup', e => keys.delete(e.code), { signal: events.signal });
  addEventListener('blur', () => { keys.clear(); pointer.x = pointer.y = 0; endOrbitDrag(); endSteerDrag(); }, { signal: events.signal });

  addEventListener('pointermove', e => {
    if (paused || introActive || portal.active || picker?.open || uiKit.isPhotoOpen || interiorGuide.isPanelOpen) {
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
    if (paused || introActive || portal.active || picker?.open || uiKit.isPhotoOpen || interiorGuide.isPanelOpen) return;
    if (orbit.dragging || steerDrag.active) return;
    leaveProcession();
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
        shiftKey: Boolean(d.shiftKey),
        repeat: Boolean(d.repeat),
        bubbles: true,
        cancelable: true,
      }));
    } else if (d.type === 'start-realm-teleport-ritual') {
      if (isEmbedded && e.source === window.parent && e.origin === location.origin) startPortalDeparture(d.targetId);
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
    fitDisplay(renderer,w,h,QUALITY_PRESETS[qualityIdx].pixelRatio,nativePixels&&qualityIdx===0);
    measureTopHud();
  };
  const checkDensity=watchScreen(syncSize,events.signal);
  syncSize();

  // 舆图保留风物说明。游览时只标注地名和时辰。
  const BL_LANDMARKS = [
    { name: '大庆殿', x: 0, z: -18, r: 120 },
    { name: '文德殿', x: -150, z: -120, r: 135 },
    { name: '宣德门', x: 0, z: 165, r: 115 },
    { name: '大内后苑', x: -60, z: -480, r: 130 },
    { name: '延福宫', x: -120, z: -640, r: 155 },
    { name: '景龙门复道', x: 120, z: -630, r: 65 },
    { name: '艮岳', x: 310, z: -580, r: 160 },
    { name: '樊楼', x: 335, z: -150, r: 90 },
    { name: '教坊司', x: 335, z: -10, r: 80 },
    { name: '大相国寺', x: 265, z: 305, r: 115 },
    { name: '开封府', x: -255, z: 305, r: 105 },
    { name: '桑家瓦子', x: playhouses[0].x, z: playhouses[0].z, r: 115 },
    { name: '开宝寺铁塔', x: 640, z: -1040, r: 165 },
    { name: '繁塔', x: 645, z: 1310, r: 140 },
    { name: '太学文庙', x: 220, z: 1245, r: 220 },
    { name: '州桥夜市', x: 0, z: 460, r: 125 },
    { name: '龙津桥', x: 0, z: 860, r: 110 },
    { name: '大虹桥', x: 1640, z: 1050, r: 165 },
    { name: '金明池', x: -1680, z: 400, r: 240 },
    { name: '琼林苑', x: -1690, z: 700, r: 165 },
    { name: '朱雀门', x: 0, z: 740, r: 105 },
    { name: '南薰门', x: 0, z: 1520, r: 135 },
  ];

  // 首帧预热渲染（确保帷幕散开瞬间 100% 满帧出画，零黑屏！）
  camera.position.copy(introPosCurve.getPoint(0));
  camera.lookAt(introLookCurve.getPoint(0));
  heroPlayer.position.fromArray(sim.state.player.position);
  updateHero(heroPlayer, 0.016, 0, { player: sim.state.player });
  updateFollowingSunShadow(0, 20, 620);
  const bootSnap = timeSystem.getSnapshot();
  updateFoliage(bootSnap.calendar,0);
  followSky(bootSnap,true);
  if (!autoSky) weatherMenu.value = WEATHER_PRESETS[weatherIndex].id;
  syncClockHud(bootSnap);
  world.update(0.016, 0, bootSnap.nightFactor, null, bootSnap);
  skySystem.update(0, 0, camera.position);
  const court=[world.imperialProcession.group,world.imperialProcession.cordonGroup].map(processionBatches);
  scene.updateMatrixWorld(true);
  for(const parts of court)parts.update();
  scene.matrixAutoUpdate = false;
  visibility=cityView(world,sunLight);
  setBootProgress(68, '点染光影', '正在准备屋宇、行人与舟车');
  await nextPaint();
  if (realmDisposed) return;
  visibility.warmup(camera);
  streetWarmup=createStreetWarmup();
  streetWarmup.group.position.copy(heroPlayer.position);
  scene.add(streetWarmup.group);
  inFlightWarmup = Promise.resolve(precompileSceneMaterialsAsync(renderer, scene, camera, [
    // A dawn panorama hides both day/night market inserts and shop signs.
    // Traverse these explicitly so turning towards the stage never compiles
    // a new silk, scroll, roof or painted shutter material on the game loop.
    world.root.getObjectByName('bianliang-instanced-megacity-wards'),
    portal.root,
    preparePooledContacts(scene),
    streetWarmup.group,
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
  ].filter(Boolean), {
    visibleRoot:world.root,
    sampleStatic:true,
    onProgress:compileReporter(({percent,label,detail})=>setBootProgress(percent,label,detail),
      68,postProcessing?93:98,'点染光影','正在准备屋宇、行人与舟车'),
  })).finally(()=>{
    streetWarmup?.group.removeFromParent();
    visibility?.restore();
  });
  await inFlightWarmup;
  inFlightWarmup = null;
  if (realmDisposed) return;
  visibility.attach(scene,camera);
  world.viewStats=visibility.stats;
  // compileAsync skips the reflected street and the moving team's depth
  // pass. Draw these while the curtain is up, even when the intro is skipped.
  // The scene pass runs once per Three.js frame. Two camera changes can
  // land in the same browser frame while building the city. Give each its
  // own pass without advancing the clock, weather or clothing animation.
  renderer.frameAutoUpdate=false;
  const bootViews=world.viewStats.bootViews=[];
  function drawBootView(name) {
    renderer.updateFrame(0);
    const before=renderer.info.render.triangles;
    skySystem.update(0,0,camera.position);
    world.update(0,0,bootSnap.nightFactor,camera.position,bootSnap);
    for(const parts of court)parts.update();
    try {
      pipeline.render();
      bootViews.push({name,frame:renderer.info.frame,triangles:renderer.info.render.triangles-before});
    } finally { visibility.restore(); }
  }
  const queue=renderer.backend?.device?.queue;
  async function firstViews() {
    if(postProcessing){
      setBootProgress(94, '车马入市', '正在准备州桥车马与随行仪卫');
      await nextPaint();
      if(realmDisposed)return;
      await world.imperialProcession.prepare(nextPaint,()=>realmDisposed);
      if(realmDisposed)return;
      const z=world.groundAt.bianRiverCenterZ(0);
      await touring.warmCarriage(0,z-41,()=>{
        if(realmDisposed)return;
        camera.position.set(5,10,z-55);
        camera.lookAt(0,5,z-17);
        updateFollowingSunShadow(0,5,z-34,true);
        drawBootView('carriage');
      });
      if(realmDisposed)return;
      // Upload the front of the procession and north bank during load.
      // The carriage arrives facing south and never draws this street.
      setBootProgress(95, '朱辇过桥', '正在准备御街仪仗与北岸屋宇');
      await nextPaint();
      if(realmDisposed)return;
      const parade=world.imperialProcession;
      // Use the actual opening lens and the tilt of the litter. A wider
      // warm-up selects different roof, wall and street detail buffers.
      const pose=processionView(parade,camera);
      if(pose?.()){
        camera.updateProjectionMatrix();
        updateFollowingSunShadow(0,5,parade.state.z,true);
        drawBootView('procession');
      }
      setBootProgress(96, '波光浮金', '正在绘制汴河倒影');
      await queue?.onSubmittedWorkDone();
      if(realmDisposed)return;
      setBootProgress(97, '御街在望', '正在准备御街近景');
      await nextPaint();
      if(realmDisposed)return;
      snapCameraNow();
      updateFollowingSunShadow(0,20,620,true);
      drawBootView('street');
      await queue?.onSubmittedWorkDone();
      if(realmDisposed)return;
    }
    setBootProgress(99, '城门初启', '正在绘制入京首景');
    await nextPaint();
    if(realmDisposed)return;
    camera.position.copy(introPosCurve.getPoint(0));
    camera.lookAt(introLookCurve.getPoint(0));
    camera.fov=54;
    camera.updateProjectionMatrix();
    const crew=renderer.shadowMap.enabled?crewDepthSamples(world.root):null;
    if(crew)scene.add(crew);
    try { drawBootView('panorama'); }
    finally {
      if(crew){
        crew.removeFromParent();
        sunLight.shadow.needsUpdate=true;
      }
    }
    await queue?.onSubmittedWorkDone();
  }
  inFlightWarmup=firstViews();
  await inFlightWarmup;
  inFlightWarmup=null;
  if(realmDisposed)return;
  const trimDistricts=districtCopies(world.root,renderer,visibility);

  setBootProgress(100, '画卷已展', '御剑入京');
  await nextPaint();
  if (realmDisposed) return;
  if (bootEl) bootEl.classList.add('is-done');
  startOpeningIntro();

  // 主循环
  const lookTarget = new THREE.Vector3();
  const desiredCam = new THREE.Vector3();
  const carryCamera=trackSharedSword();
  let lastT = null;
  let elapsed = 0;
  let fpsCount = 0;
  let fpsAccum = 0;
  let liveFps = 60;
  let lastHudText = '';
  let lastFov = 62;
  let discoveryTimer = 0;
  let lastAnnouncedOutingId = 0;

  const almanac=createAlmanac({
    timeline:timeSystem.timeline,trigger:locSubEl,signal:events.signal,
    allowed:()=>!isPreview&&!introActive&&!portal.active&&!picker?.open&&!uiKit.isMapOpen&&
      !uiKit.isPhotoOpen&&!interiorGuide.isPanelOpen,
    onOpen(){
      keys.clear();pointer.x=pointer.y=0;endOrbitDrag();endSteerDrag();
    },
    onChange(stamp){
      timeSystem.syncClock(stamp);
      const snap=timeSystem.getSnapshot();
      syncClockHud(snap);
      followSky(snap);
      applyAtmosphere(false,true);
      if(paused)setPaused(false);
      showToast(clockLabel(snap)+' · '+(stamp.calendar.festival||stamp.calendar.term),3);
    },
  });
  function frame(now) {
    if (realmDisposed) return;
    rafId = requestAnimationFrame(frame);
    if (almanac.open) { lastT=null; return; }
    checkDensity();
    const wallDelta = lastT === null ? .016 : Math.max(0, (now - lastT) / 1000);
    const dt = Math.min(.05, wallDelta);
    lastT = now;
    // One TSL frame per simulated frame, shared by reflections and the main pass.
    renderer.updateFrame(paused ? 0 : dt);

    fpsCount++;
    fpsAccum += wallDelta;
    if (fpsAccum >= 0.5) {
      liveFps = Math.round(fpsCount / Math.max(0.001, fpsAccum));
      fpsCount = 0;
      fpsAccum = 0;
    }

    let timeSnap = timeSystem.getSnapshot();

    if (!paused) {
      elapsed += dt;
      const beforeClock = timeSnap;
      timeSnap = timeSystem.update(dt);
      const jumped = Math.abs(timeSnap.hour - beforeClock.hour) > .25 || timeSnap.day !== beforeClock.day;
      updateFoliage(timeSnap.calendar,dt);
      followSky(timeSnap);
      const wpNow = WEATHER_PRESETS[weatherIndex];
      atmosphere.change(wpNow,dt);
      if (transitionTime > 0) {
        transitionTime = Math.max(0,transitionTime-dt);
        for (const key of ['cloud','snow','rain','sunMul','fogMul']) {
          const target = wpNow[key] ?? 0;
          climate[key] = transitionTime ? THREE.MathUtils.damp(climate[key],target,.85,dt) : target;
        }
        applyAtmosphere();
        atmoSyncAccum = 0;
      } else if (jumped || timeSystem.timeScale > 0 && (atmoSyncAccum += dt) >= .8) {
        atmoSyncAccum = 0;
        applyAtmosphere();
      }
      syncClockHud(timeSnap);
      const wind = updateGlobalWind(dt, { targetStrength:wpNow.wind, rainIntensity:climate.rain });
      portal.update(portal.active ? Math.min(wallDelta, 0.16) : dt, sim.state.player, camera,
        !introActive && !uiKit.isPhotoOpen && !uiKit.isMapOpen && !interiorGuide.isPanelOpen && !picker?.open);
      const heroPosNow = {
        x: sim.state.player.position[0],
        y: sim.state.player.position[1],
        z: sim.state.player.position[2],
        active: touring.mode === 'walk' && !sim.state.player.walkAirborne,
        onFoot: touring.mode === 'walk',
        lightDirection: sunDir,
        sunlight: climate.sunMul * (1 - timeSnap.nightFactor),
      };
      // Skipping the intro or finding a road for the carriage can move
      // the rider hundreds of metres. Resolve the new view before culling
      // and reflections. Normal orbit and follow distances stay below 25 m.
      if (!introActive && !portal.active && !uiKit.isPhotoOpen &&
          camera.position.distanceToSquared(heroPosNow)>64*64) snapCameraNow();
      world.update(dt, elapsed, timeSnap.nightFactor, camera.position, timeSnap, heroPosNow);

      if(portal.active||introActive)companion.update(dt,true);
      if (portal.active) {
        const p = sim.state.player;
        heroPlayer.position.fromArray(p.position);
        heroPlayer.rotation.set(p.pitch * 0.4, -p.yaw, 0, 'YXZ');
        if (heroPlayer.userData?.hero?.rider) heroPlayer.userData.hero.rider.visible = true;
        updateHero(heroPlayer, dt, elapsed, { player: p });
        effects.update(dt, elapsed, sim.state, { firstPerson: false });
        updateFollowingSunShadow(...p.position);
      } else if (introActive) {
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

        if (rawT >= 1.0) finishOpeningIntro();
      } else {
        if (orbit.active) {
          orbit.yaw += ((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)) * dt;
          orbit.pitch = THREE.MathUtils.clamp(orbit.pitch + ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * dt * 0.65, -0.3, 1.12);
        }
        const key = travelKeys(keys, touring.mode === 'flight');
        const turnInput = orbit.active ? 0 : key.turn;
        const pitchInput = orbit.active ? 0 : key.pitch * .65;

        if (touring.mode === 'flight') {
          if (!orbit.active) {
            const keyPitchDir = key.pitch;
            if (keyPitchDir !== 0) {
              steerDrag.flightPitch = THREE.MathUtils.clamp(steerDrag.flightPitch + keyPitchDir * 1.05 * dt, PITCH_MIN, PITCH_MAX);
            }
          }
          const input = {
            forward: key.forward,
            turn: turnInput,
            pitch: THREE.MathUtils.clamp(steerDrag.flightPitch / 0.95, -1, 1),
            lift: key.lift,
            boost: key.boost,
            brake: key.brake,
          };
          sim.update(dt, input);
          const p = sim.state.player;
          p.position[0] = THREE.MathUtils.clamp(p.position[0], -2720, 2720);
          p.position[2] = THREE.MathUtils.clamp(p.position[2], -2720, 2720);
          p.position[1] = THREE.MathUtils.clamp(p.position[1], 1.8, 1080);
          touring.update(dt, elapsed, { nightFactor: timeSnap.nightFactor });
        } else {
          touring.update(dt, elapsed, {
            forward: key.forward,
            turn: turnInput,
            pitchInput,
            boost: key.boost,
            jump: key.jump,
            nightFactor: timeSnap.nightFactor,
            speedScale: sim.speedScale,
          });
        }

        const p = sim.state.player;
        if (touring.mode === 'flight') {
          heroPlayer.position.fromArray(p.position);
          heroPlayer.rotation.set(p.pitch * 0.4, -p.yaw, p.bank * 0.35, 'YXZ');
        }
        sim.state.dayNight=timeSnap;
        sim.state.weather=climate;
        companionLight.direction=sunDir;
        companionLight.sunlight=heroPosNow.sunlight;
        companion.update(dt);
        const viewMode = companion.viewMode(cameraMode);
        const isFirst = viewMode === 'first' && !orbit.active;
        if(touring.mode!=='flight')touring.applyHeroPose();
        const rider=heroPlayer.userData?.hero?.rider;
        const riderHidden=rider&&!rider.visible;
        if (rider) rider.visible = !isFirst;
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
          effects.update(dt, elapsed, sim.state, { firstPerson: isFirst, shared: companion.joined&&companion.ready });
        }

        const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
        const rx = Math.cos(p.yaw), rz = Math.sin(p.yaw);
        let tCam = touring.getCameraParams(viewMode);
        const palaceTalk=touring.isWalking&&viewMode==='follow'&&!orbit.active&&world.palaceStaff?.nearby(p);
        // Keep a conversational distance without changing the player's aim.
        // Turn, move away or switch to first person to recover the normal lens.
        if(palaceTalk?.kind==='court-notice'){
          tCam={...tCam,dist:1.021,height:1.589,lookUp:1.457,fov:46,sideOff:palaceTalk.shoulder*1.12,lookDist:1.817};
        }else if(palaceTalk?.kind==='court-drum'){
          tCam={...tCam,dist:1.832,height:1.861,lookUp:1.336,fov:48,sideOff:-1.248,lookDist:2.611};
        }else if(palaceTalk?.board){
          // Aim along the player's chosen heading, at table distance. The
          // closer shoulder view leaves both seated silhouettes in frame.
          const b=palaceTalk.board;
          const range=THREE.MathUtils.clamp((b.x-p.position[0])*fx+(b.z-p.position[2])*fz,.96,2.293);
          tCam={...tCam,dist:1.28,height:1.891,lookUp:1.248,fov:49,sideOff:1.312,lookDist:range};
        }else if(touring.isWalking&&viewMode==='follow'&&!orbit.active&&
          ((world.harbor?.life.nearby(p)&&world.harbor.life.nearby(p,true))||
           (world.courts?.life?.nearby(p)&&world.courts.life.nearby(p,true))||
           palaceTalk||world.fieldCrew?.nearby(p))){
          tCam={...tCam,dist:2.57,height:1.579,lookUp:1.44,fov:56,sideOff:1.116};
        }else if(touring.isWalking&&viewMode==='follow'&&!orbit.active&&world.vendors?.nearby(p)){
          tCam={...tCam,dist:1.939,height:1.732,lookUp:1.384,fov:54,sideOff:1.111};
        }else if(touring.isWalking&&viewMode==='follow'&&!orbit.active&&world.theatres?.nearby(p,true)){
          tCam={...tCam,dist:2.469,height:1.716,lookUp:2.219,fov:56,sideOff:1.11};
        }
        const effPitch = safePitch(p.pitch);
        if(watchParty&&(touring.mode!=='flight'||orbit.active||steerDrag.active||keys.size||!watchParty()))leaveProcession();
        const sharedSword=companion.joined&&companion.ready&&(touring.mode==='flight'||touring.isWaterWalking);
        carryCamera(sharedSword&&!watchParty&&!isFirst,p.position,camera.position);
        if (watchParty) {
          // Camera already set from the current litter pose.
        } else if (isFirst) {
          const walkBob = touring.isWalking && !touring.isWaterWalking && p.speed > 0.6
            ? Math.sin(elapsed * (p.speed > 7.5 ? 11.5 : 8.2)) * 0.042
            : (touring.isCarriage && p.speed > 0.4
              ? Math.sin(elapsed * (6.2 + p.speed * 0.45)) * 0.018 * Math.min(1, p.speed / 5)
              : Math.sin(elapsed * 2.15) * 0.008);
          const eyeFwd = tCam?.eyeOffsetFwd ?? (companion.joined?1.148:.22);
          const eyeY = p.position[1] + (tCam?.eyeHeight ?? 1.66) + walkBob;
          const eyeSide=tCam?.eyeSide??0;
          camera.position.set(p.position[0]+fx*eyeFwd+rx*eyeSide,eyeY,p.position[2]+fz*eyeFwd+rz*eyeSide);
          if(touring.isWalking)clipBoom(sim,p.position[0],eyeY,p.position[2],camera.position,.124);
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
          } else if(sharedSword&&(viewMode==='follow'||viewMode==='side')) {
            frameSharedSword(desiredCam,lookTarget,p.position,p.yaw,effPitch,p.speed,1,viewMode==='side');
            desiredCam.y=Math.max(desiredCam.y,world.surfaceYAt(desiredCam.x,desiredCam.z)+.95);
            if(touring.isWaterWalking)touring.resolveCameraCollision(p.position[0],p.position[1]+1.15,p.position[2],desiredCam);
          } else {
            const together=companion.joined&&companion.ready&&viewMode==='follow';
            let dist = baseDist, camH = height, sideOff = tCam?.sideOff ?? 0;
            if (viewMode === 'follow') {
              dist = baseDist * Math.cos(effPitch * 0.55);
              if(together&&touring.isWalking)sideOff=.366;
              camH = Math.max(tCam ? 0.72 : 1.05, height - Math.sin(effPitch) * baseDist * (tCam ? 0.55 : 0.45));
            } else if (!tCam && viewMode === 'side') {
              sideOff = baseDist * 0.95;
              camH = Math.max(0.9, height * 0.55 - Math.sin(effPitch) * baseDist * 0.35);
              targetFov = 60;
            } else if (!tCam && viewMode === 'aerial') {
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
            if (touring.mode !== 'flight' && viewMode !== 'aerial') {
              const outer=touring.isCarriage||touring.isBoating?desiredCam.clone():null;
              touring.resolveCameraCollision(p.position[0], p.position[1] + 1.48, p.position[2], desiredCam);
              if(outer)clearRideView(sim,p,desiredCam,outer);
            }
            if (viewMode !== 'follow') {
              lookTarget.set(p.position[0], p.position[1] + (tCam?.lookUp ?? 1.15) + Math.sin(effPitch) * 6, p.position[2]);
            } else {
              const lookDist = tCam?.lookDist ?? (tCam ? 24 : 32);
              const cosP = Math.cos(effPitch);
              lookTarget.set(
                p.position[0] + fx * cosP * lookDist,
                p.position[1] + (tCam?.lookUp ?? Math.min(2.0, height)) + Math.sin(effPitch) * lookDist,
                p.position[2] + fz * cosP * lookDist,
              );
            }
          }
          if(!orbit.active&&viewMode==='follow'&&touring.isWalking)companion.framePair(desiredCam,lookTarget);
          const leavingEyes=viewMode!==cameraMode&&insideRider(camera.position,p.position);
          camera.position.lerp(desiredCam, leavingEyes ? 1 : 1 - Math.exp(-(steerDrag.active ? 16 : 8.5) * dt));
          if(!orbit.active&&(touring.isBoating||touring.isCarriage))stayOutsideCabin(p,camera.position,desiredCam);
          world.eastMarket?.resolveCamera(p.position,camera.position,touring.mode,viewMode);
          if(touring.isWalking&&viewMode!=='aerial')clearGardenGate(world.lots,p.position,camera.position);
          if(touring.isWalking){
            const [x,y,z]=p.position;
            clipBoom(sim,x,y+1.46,z,camera.position);
            if(rider&&insideRider(camera.position,p.position,riderHidden))rider.visible=false;
          }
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

        let nearName = '东京开封府';
        for (const lmItem of BL_LANDMARKS) {
          if (Math.hypot(p.position[0] - lmItem.x, p.position[2] - lmItem.z) <= lmItem.r) {
            nearName = lmItem.name;
            break;
          }
        }
        if (p.position[0] >= 70 && p.position[0] <= 430 && Math.abs(p.position[2]-612) < 20) nearName = '州桥东市';
        nearName=world.harbor?.nearName(p.position)??nearName;
        if(touring.isWalking){
          const plot=world.lots?.at(p.position[0],p.position[2]);
          if(plot?.key==='marketPlaza')nearName='汴水清音 · 瓦肆';
          else if(plot?.key==='commercial')nearName='坊市 · 彩棚街';
        }
        const modeTag = touring.isBoating
          ? (touring.boatAutoCruise ? '泛舟自流' : '泛舟游汴')
          : (touring.isCarriage
            ? (touring.carriageAutoCruise ? '乘车巡城' : (isFirst ? '车厢坐乘' : '乘车游汴'))
            : (touring.isWaterWalking ? '踏水凌波' : (touring.isWalking ? '落地漫步' : `海拔 ${Math.round(p.position[1])} 丈`)));
        if (portal.inside) nearName = '宣德门';
        const hideGate = !portal.inside;
        if (gateLink.hidden !== hideGate) gateLink.hidden = hideGate;
        if(placeEl.textContent!==nearName)placeEl.textContent=nearName;
        const detail=document.body.classList.contains('show-performance')?` · ${Math.round(p.speed)} m/s · ${liveFps} FPS · ${renderer.domElement.width}×${renderer.domElement.height}`:'';
        const hudLine=`${clockLabel(timeSnap)} · ${timeSnap.subName} · ${modeTag}${detail}`;
        if (hudLine !== lastHudText) {
          locSubEl.textContent = hudLine;
          lastHudText = hudLine;
        }

        if (uiKit.isMapOpen) {
          uiKit.redrawMap(p, nearName);
        }

      }
      skySystem.update(dt,elapsed,camera.position);
      atmosphere.update(dt,camera.position,wind,wind.rain,scene.fog.color,sunDir);
      atmosphere.updateTracks(dt,heroPlayer,touring.isWalking&&!sim.state.player.walkAirborne
        && !touring.isWaterWalking&&!introActive&&!portal.active);
      windRibbons.update(elapsed,camera.position);
      rainSystem.update(dt,wind,wind.rain);
    }

    interiorGuide.update(dt, elapsed, camera, sim.state.player.position, {
      walking: touring.isWalking,
      hidden: introActive || portal.active || uiKit.isPhotoOpen || uiKit.isMapOpen || uiKit.isUIHidden || paused,
    });

    const stall=!companion.embracing&&stallInReach();
    const label=stall&&(stall.label??stalls[stall.kind][0]);
    const pairedBar=updatePartnerActions(paused||portal.active||introActive||uiKit.isMapOpen||uiKit.isPhotoOpen||
      uiKit.isUIHidden||interiorGuide.isPanelOpen,label);
    talk.hidden=!stall||pairedBar||uiKit.isUIHidden;
    if(!talk.hidden){
      if(talk.dataset.kind!==stall.kind||talk.dataset.label!==label){
        talk.dataset.kind=stall.kind;
        talk.dataset.label=label;
        talk.textContent='X　'+label;
      }
    }
    audio.update(dt, sim.state.player, {
      marketActivity: world.eastMarket.stats.open / world.eastMarket.stats.stalls,
      paused: paused || introActive,
      walking: (touring.isWalking && !touring.isWaterWalking) || touring.isCarriage,
      windStrength: climate.wind,
      nearWater: touring.isBoating || touring.isWaterWalking || world.groundAt.isWater(sim.state.player.position[0], sim.state.player.position[2], 32) || world.groundAt.isInUrbanCreek(sim.state.player.position[0], sim.state.player.position[2], 14),
    });

    updateSkinnedShowcaseActors(dt, camera.position, 54);
    heroPlayer.userData.hero.selectDetail?.(camera, heroPlayer);
    setCanopyFocus(heroPlayer.position,!introActive && touring.isWalking && heroPlayer.visible);
    woods?.update(camera, introActive ? null : heroPlayer.position);
    terrainLOD?.update(camera.position.x,camera.position.z,Math.max(1,camera.projectionMatrix.elements[5]/1.664));
    if (renderer.info?.reset) renderer.info.reset();
    // Reflections, sun and main camera share the poses computed this tick.
    // Avoid walking every hidden neighbourhood again for each camera.
    const auto=scene.matrixWorldAutoUpdate;
    if(auto)commitVisibleMatrices(scene);
    for(const parts of court)parts.update();
    scene.matrixWorldAutoUpdate=false;
    try { pipeline.render(); }
    finally {
      scene.matrixWorldAutoUpdate=auto;
      visibility.restore();
    }
    trimDistricts(camera);
  }
  rafId = requestAnimationFrame(frame);

  window.__bianliang = {
    sim, world, timeSystem, effects, audio, uiKit, touring, companion, camera, renderer, pipeline, interiorGuide,
    setPaused, cycleCameraMode, cycleTimeOfDay, cycleTimeFlowSpeed, cycleWeather, cycleQuality,
    setWeather, atmosphere, get weather(){return WEATHER_PRESETS[weatherIndex].id;},
    cycleSpeedScale, toggleAudioMute, toggleWalkingMode, toggleBoatingMode, toggleCarriageMode,
    teleportLocal, startOpeningIntro, finishOpeningIntro, portal, openMainTeleportPicker,
  };
}

if (document.getElementById('bianliang-app')) {
  document.head.appendChild(styleEl);
  initBianliangRealm();
}
