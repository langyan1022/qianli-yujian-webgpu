import * as THREE from 'three/webgpu';
import { pass, float, Fn, vec3, vec4, select, min } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

// ============================================================================
// Three.js r188dev Native WebGPU Renderer, RenderPipeline (HDR Bloom) & PMREM IBL
// ============================================================================

/**
 * Initializes Three.js r188dev `WebGPURenderer` natively.
 * Automatically utilizes hardware WebGPU (WGSL) when supported, and falls back
 * transparently to Three.js's built-in TSL WebGL2 backend if WebGPU adapter is unavailable.
 */
function classifyGPUAdapter(info = {}, fallbackName = '') {
  const vendor = String(info.vendor || '').trim();
  const architecture = String(info.architecture || '').trim();
  const device = String(info.device || '').trim();
  const description = String(info.description || fallbackName || '').trim();
  const combined = `${vendor} ${architecture} ${device} ${description}`.toLowerCase();

  const isSoftware = Boolean(info.isFallbackAdapter) || /swiftshader|llvmpipe|microsoft basic|warp|software/.test(combined);
  const isNvidia = /nvidia|geforce|rtx|gtx|quadro|ampere|ada|turing|blackwell/.test(combined);
  const isAmd = /\bamd\b|radeon|rdna/.test(combined);
  const isIntel = /\bintel\b|iris|uhd|gen-12|xe-lp/.test(combined);
  const isApple = /\bapple\b/.test(combined);

  const isDiscrete = !isSoftware && (isNvidia || (isAmd && !/integrated|vega\s*[0-9]\b|610m|680m|780m/.test(combined)));
  const isIntegrated = !isSoftware && !isDiscrete && (isIntel || isAmd);
  const tier = isSoftware ? 'software' : (isDiscrete ? 'discrete' : (isApple ? 'apple' : (isIntegrated ? 'integrated' : 'unknown')));

  let shortLabel = '';
  if (isSoftware) shortLabel = '软件渲染';
  else if (isNvidia) shortLabel = description && /rtx|gtx|geforce/i.test(description) ? description.replace(/^NVIDIA\s+/i, '').slice(0, 22) : 'NVIDIA 独显';
  else if (isDiscrete && isAmd) shortLabel = 'AMD 独显';
  else if (isIntel) shortLabel = 'Intel 核显';
  else if (isApple) shortLabel = 'Apple GPU';
  else if (vendor) shortLabel = vendor.toUpperCase();

  return {
    vendor,
    architecture,
    device,
    description,
    tier,
    isDiscrete,
    isIntegrated,
    isSoftware,
    shortLabel,
  };
}

export async function createSongWebGPURenderer({
  canvas = undefined,
  antialias = true,
  powerPreference = 'high-performance',
  maxPixelRatio = 2,
  toneMapping = THREE.ACESFilmicToneMapping,
  toneMappingExposure = 1.0,
  shadowMapEnabled = true,
  shadowMapType = THREE.PCFShadowMap,
  forceWebGL = false,
} = {}) {
  const params = {
    antialias,
    powerPreference,
    forceWebGL,
  };
  if (canvas) params.canvas = canvas;

  const renderer = new THREE.WebGPURenderer(params);
  await renderer.init();

  const isWebGPU = Boolean(renderer.backend?.isWebGPUBackend);

  // 检测实际绑定的硬件 GPU（独显 vs 核显 vs 软件渲染）
  let rawAdapterInfo = renderer.backend?.device?.adapterInfo || null;
  let webglRendererName = '';
  if (isWebGPU && !rawAdapterInfo && typeof navigator !== 'undefined' && navigator.gpu?.requestAdapter) {
    try {
      const probe = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      rawAdapterInfo = probe?.info || null;
    } catch { /* ignore */ }
  } else if (!isWebGPU && renderer.backend?.gl) {
    try {
      const gl = renderer.backend.gl;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) webglRendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    } catch { /* ignore */ }
  }
  const gpu = classifyGPUAdapter(rawAdapterInfo || {}, webglRendererName);

  // 核显/软件渲染自动收敛像素比防填满显存带宽，独显全速释放！
  const effectiveMaxDpr = gpu.isSoftware
    ? Math.min(maxPixelRatio, 0.8)
    : (gpu.isIntegrated ? Math.min(maxPixelRatio, 1.0) : maxPixelRatio);
  const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
  renderer.setPixelRatio(Math.min(dpr, effectiveMaxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = toneMapping;
  renderer.toneMappingExposure = toneMappingExposure;
  renderer.shadowMap.enabled = shadowMapEnabled;
  renderer.shadowMap.type = shadowMapType;

  const engineTag = isWebGPU ? `WebGPU · r${THREE.REVISION}` : `WebGL2-TSL · r${THREE.REVISION}`;
  const backendLabel = gpu.shortLabel
    ? (gpu.isIntegrated || gpu.isSoftware ? `${engineTag} · ${gpu.shortLabel} (点此切独显)` : `${engineTag} · ${gpu.shortLabel}`)
    : engineTag;

  if (typeof window !== 'undefined') {
    window.__webgpuInfo = {
      revision: THREE.REVISION,
      isWebGPU,
      backend: isWebGPU ? 'webgpu' : 'webgl2-fallback',
      label: backendLabel,
      gpu,
    };
  }

  return { renderer, isWebGPU, backendLabel, gpu };
}

/**
 * Builds a Three.js r188dev `THREE.RenderPipeline` with HDR Scene Pass +
 * Selective High-Threshold Bloom (makes lanterns, sunlit water glints,
 * golden Taiji formations, flight gates, and sword-qi trails glow silkily
 * without ever washing out the Song mineral landscape!).
 */
export function createSongRenderPipeline(
  renderer,
  scene,
  camera,
  {
    bloomStrength = 0.24,
    bloomRadius = 0.42,
    bloomThreshold = 0.88,
    enabled = true,
  } = {},
) {
  let renderPipeline = null;
  let bloomNode = null;
  let scenePass = null;
  let active = Boolean(enabled);

  if (active && renderer?.isWebGPURenderer) {
    try {
      renderPipeline = new THREE.RenderPipeline(renderer);
      scenePass = pass(scene, camera);
      const scenePassColor = scenePass.getTextureNode('output');
      // 严防 NaN / Infinity / 极亮火萤高光污染 5 级 Bloom 高斯金字塔引发全屏刺眼白光爆闪！
      const safeSceneColor = Fn(() => {
        const c = scenePassColor;
        const rOk = c.r.greaterThanEqual(0.0).and(c.r.lessThan(32.0));
        const gOk = c.g.greaterThanEqual(0.0).and(c.g.lessThan(32.0));
        const bOk = c.b.greaterThanEqual(0.0).and(c.b.lessThan(32.0));
        return vec4(
          select(rOk, c.r, float(0.0)),
          select(gOk, c.g, float(0.0)),
          select(bOk, c.b, float(0.0)),
          c.a,
        );
      })();
      const bloomInput = vec4(min(safeSceneColor.rgb, vec3(2.0)), safeSceneColor.a);
      bloomNode = bloom(bloomInput, bloomStrength, bloomRadius, bloomThreshold);
      renderPipeline.outputNode = safeSceneColor.add(bloomNode);
    } catch (err) {
      console.warn('[WebGPU RenderPipeline] Falling back to direct renderer.render:', err);
      renderPipeline = null;
      bloomNode = null;
      active = false;
    }
  }

  return {
    renderPipeline,
    bloomNode,
    scenePass,
    isActive: () => active && renderPipeline !== null,
    setBloom({ strength, radius, threshold } = {}) {
      if (!bloomNode) return;
      if (strength !== undefined) bloomNode.strength.value = strength;
      if (radius !== undefined) bloomNode.radius.value = radius;
      if (threshold !== undefined) bloomNode.threshold.value = threshold;
    },
    setEnabled(next) {
      active = Boolean(next);
    },
    render() {
      if (active && renderPipeline) {
        renderPipeline.render();
      } else {
        renderer.render(scene, camera);
      }
    },
    dispose() {
      if (renderPipeline?.dispose) renderPipeline.dispose();
    },
  };
}

/**
 * Bakes a real physically-filtered WebGPU PMREM IBL environment map directly from
 * a sky mesh (or a lightweight clone of its sky dome material) so bronze roofs,
 * glazed imperial tiles, silk robes, carved stone, and weapons reflect authentic
 * Song-painting sky light!
 */
export function bakeSkyPMREM(renderer, skyMaterial, { sigma = 0.035, near = 0.1, far = 2000 } = {}) {
  if (!renderer || typeof THREE.PMREMGenerator !== 'function') return null;
  try {
    const envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), skyMaterial);
    envDome.frustumCulled = false;
    envScene.add(envDome);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const rt = pmrem.fromScene(envScene, sigma, near, far);
    pmrem.dispose();
    envDome.geometry.dispose();
    return rt;
  } catch (err) {
    console.warn('[WebGPU PMREM] Skipped IBL bake:', err);
    return null;
  }
}

/**
 * Mounts a sleek, unobtrusive Song-style WebGPU r188dev engine badge in the bottom-right corner.
 */
export function mountWebGPUBadge(backendLabel, parent = document.body) {
  if (typeof document === 'undefined' || !parent) return null;
  const gpu = typeof window !== 'undefined' ? window.__webgpuInfo?.gpu : null;
  const needDiscreteHint = Boolean(gpu && (gpu.isIntegrated || gpu.isSoftware));
  const existing = document.getElementById('song-webgpu-badge');
  if (existing) {
    existing.textContent = backendLabel;
    return existing;
  }
  const el = document.createElement('div');
  el.id = 'song-webgpu-badge';
  el.textContent = backendLabel;
  Object.assign(el.style, {
    position: 'fixed',
    right: '12px',
    bottom: '10px',
    zIndex: '25',
    pointerEvents: needDiscreteHint ? 'auto' : 'none',
    cursor: needDiscreteHint ? 'pointer' : 'default',
    padding: '3px 10px',
    borderRadius: '999px',
    fontSize: '11px',
    letterSpacing: '0.06em',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: needDiscreteHint ? '#ffe8a8' : 'rgba(246, 236, 210, 0.86)',
    background: needDiscreteHint ? 'rgba(92, 42, 18, 0.78)' : 'rgba(22, 34, 30, 0.56)',
    border: needDiscreteHint ? '1px solid rgba(255, 206, 102, 0.72)' : '1px solid rgba(226, 192, 114, 0.36)',
    backdropFilter: 'blur(6px)',
  });

  if (needDiscreteHint) {
    el.title = '当前浏览器正在使用核显/软件渲染，点击查看切换独立显卡（RTX/RX）步骤';
    let tipCard = null;
    el.addEventListener('click', () => {
      if (tipCard) {
        tipCard.remove();
        tipCard = null;
        return;
      }
      tipCard = document.createElement('div');
      tipCard.id = 'song-gpu-switch-guide';
      Object.assign(tipCard.style, {
        position: 'fixed',
        right: '12px',
        bottom: '38px',
        zIndex: '30',
        width: 'min(330px, 88vw)',
        padding: '12px 14px',
        borderRadius: '10px',
        background: 'rgba(24, 28, 26, 0.94)',
        border: '1px solid rgba(232, 194, 112, 0.55)',
        color: '#f5ecd4',
        fontSize: '12px',
        lineHeight: '1.65',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      });
      const currentDesc = gpu.description || gpu.shortLabel || '核显';
      tipCard.innerHTML = [
        '<div style="font-weight:700;color:#ffd982;margin-bottom:4px;">切换独立显卡（RTX / AMD 独显）提速指南</div>',
        `<div style="opacity:0.86;margin-bottom:6px;">当前检测到：<strong>${currentDesc}</strong>。本游戏已请求高性能独显，但 Windows 默认常将浏览器锁定在核显：</div>`,
        '<ol style="margin:0 0 8px 16px;padding:0;opacity:0.92;">',
        '<li>打开 Windows <strong>设置 → 系统 → 屏幕 → 显示卡</strong></li>',
        '<li>在应用列表中找到浏览器（Chrome / Edge）→ 点「选项」</li>',
        '<li>选择 <strong>高性能（独立 GPU）</strong> 保存，并<strong>彻底重启浏览器</strong></li>',
        '</ol>',
        '<div style="opacity:0.75;font-size:11px;">或在浏览器地址栏打开 <code>edge://flags</code> / <code>chrome://flags</code>，确认已开启硬件加速与 WebGPU。</div>',
      ].join('');
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = '知道了';
      Object.assign(closeBtn.style, {
        marginTop: '8px',
        padding: '3px 12px',
        borderRadius: '6px',
        border: '1px solid rgba(232,194,112,0.5)',
        background: 'rgba(138, 43, 32, 0.85)',
        color: '#fff6de',
        fontSize: '11.5px',
        cursor: 'pointer',
      });
      closeBtn.addEventListener('click', () => {
        tipCard?.remove();
        tipCard = null;
      });
      tipCard.appendChild(closeBtn);
      parent.appendChild(tipCard);
    });
  }

  parent.appendChild(el);
  return el;
}

export { float };
