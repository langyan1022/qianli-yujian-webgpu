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

// ============================================================================
// WebGPU 零卡顿异步着色器管线预编译注册器（彻底根除疾飞途中同步 DXIL 编译 200~2900ms 冻结！）
// ============================================================================
let _activeCompileCtx = null;
const _precompiledMatKeys = new Set();
let _precompileQueue = Promise.resolve();

export function registerActiveWebGPUContext(renderer, scene, camera) {
  if (!renderer || !scene || !camera) return;
  _activeCompileCtx = { renderer, scene, camera };
  _precompiledMatKeys.clear();
}

function getMatCompileTag(mat) {
  if (!mat) return null;
  // 仅当材质显式声明了自身 customProgramCacheKey（而非继承 Material/NodeMaterial 原型默认方法！）时才按共享 key 归并！
  if (Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') && typeof mat.customProgramCacheKey === 'function') {
    try {
      const k = mat.customProgramCacheKey();
      if (k) return `key:${mat.type}:${k}`;
    } catch { /* ignore */ }
  }
  return `uuid:${mat.uuid}`;
}

function getObjCompileTag(obj, mat) {
  const mTag = getMatCompileTag(mat);
  if (!mTag) return null;
  const geo = obj?.geometry;
  const attrNames = geo?.attributes ? Object.keys(geo.attributes).sort().join(',') : '';
  const idxBits = geo?.index ? (geo.index.array instanceof Uint32Array ? 32 : 16) : 0;
  const morphCnt = geo?.morphAttributes?.position?.length || 0;
  const hasMorphTex = Boolean(obj?.morphTexture);
  // Three.js WebGPU MorphNode 将几何顶点数编入 WGSL 顶点着色器常量，需按顶点数区分不同 Morph 原型！
  const morphVerts = hasMorphTex ? (geo?.attributes?.position?.count || 0) : 0;
  const hasInstCol = Boolean(obj?.instanceColor);
  const instKind = obj?.isInstancedMesh
    ? (obj.instanceMatrix?.isStorageInstancedBufferAttribute ? 's' : 'a')
    : '-';
  const bones = obj?.skeleton?.bones?.length || 0;
  const recvSh = obj?.receiveShadow ? 1 : 0;
  const texSamp = mat.map ? `${mat.map.minFilter}:${mat.map.magFilter}:${mat.map.wrapS}:${mat.map.wrapT}` : '0';
  const mapSig = `${mat.map ? 1 : 0}${mat.normalMap ? 1 : 0}${mat.roughnessMap ? 1 : 0}${mat.metalnessMap ? 1 : 0}${mat.bumpMap ? 1 : 0}${mat.alphaMap ? 1 : 0}${mat.vertexColors ? 1 : 0}${mat.transparent ? 1 : 0}${mat.side ?? 0}`;
  return `${mTag}|${mapSig}|T:${texSamp}|A:${attrNames}|X:${idxBits}|M:${morphCnt}:${morphVerts}|I:${instKind}|IC:${hasInstCol ? 1 : 0}|S:${obj?.isSkinnedMesh ? 1 : 0}:${bones}|R:${recvSh}|L:${obj?.isLine ? 1 : 0}|P:${obj?.isPoints ? 1 : 0}`;
}

/**
 * 启动期统一异步预编译全场景 + 全特效 + 阴影通道管线（修复旧版 drawRange=0、视锥外漏编与远距 castShadow=false 漏编译问题！）
 */
export async function precompileSceneMaterialsAsync(renderer, scene, camera, roots = [], { warmupShadows = false } = {}) {
  if (!renderer || typeof renderer.compileAsync !== 'function' || !scene || !camera) return;
  const seenMats = new Set();
  const seenShadowKeys = new Set();
  const touchedVis = new Map();
  const touchedCount = new Map();
  const touchedDrawRange = new Map();
  const touchedGroups = new Map();
  const touchedShadow = new Map();
  const touchedCull = new Map();

  const ensureVisibleChain = node => {
    let cur = node;
    while (cur && cur !== scene) {
      if (!cur.visible) {
        if (!touchedVis.has(cur)) touchedVis.set(cur, false);
        cur.visible = true;
      }
      cur = cur.parent;
    }
  };

  const scanList = roots.length > 0 ? roots : [scene];
  for (let ri = 0; ri < scanList.length; ri++) {
    const rootNode = scanList[ri];
    if (!rootNode?.traverse) continue;
    rootNode.traverse(obj => {
      if (!(obj.isMesh || obj.isInstancedMesh || obj.isSprite || obj.isPoints || obj.isLine)) return;
      if (obj.isWater) return;
      const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
      let hasNew = false;
      let needsShadowCompile = false;
      const mayCastShadow = Boolean(obj.castShadow || obj.userData?.willCastShadow);
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        if (!m) continue;
        const tag = getObjCompileTag(obj, m);
        if (tag && !seenMats.has(tag)) {
          seenMats.add(tag);
          _precompiledMatKeys.add(tag);
          hasNew = true;
        }
        if (tag && mayCastShadow && !m.transparent && !seenShadowKeys.has(tag)) {
          seenShadowKeys.add(tag);
          _precompiledMatKeys.add(`${tag}|SH:1`);
          if (!obj.castShadow) needsShadowCompile = true;
        }
      }
      const isSwordVfx = typeof obj.name === 'string' && obj.name.startsWith('sword-');
      if (obj.geometry && (warmupShadows || hasNew || isSwordVfx || needsShadowCompile)) {
        const geo = obj.geometry;
        const maxVerts = geo.index ? geo.index.count : (geo.attributes?.position?.count || 0);
        const minStep = (obj.isLine || obj.isLineSegments) ? 2 : (obj.isPoints ? 1 : 6);
        if (Array.isArray(geo.groups) && geo.groups.length > 1) {
          if (!touchedGroups.has(geo)) {
            touchedGroups.set(geo, geo.groups.map(g => g.count));
            for (let g = 0; g < geo.groups.length; g++) {
              if (geo.groups[g].count > minStep) geo.groups[g].count = minStep;
            }
          }
          if (geo.drawRange && geo.drawRange.count === 0 && maxVerts >= 2) {
            if (!touchedDrawRange.has(geo)) touchedDrawRange.set(geo, { ...geo.drawRange });
            geo.setDrawRange(0, maxVerts);
          }
        } else if (geo.drawRange && maxVerts >= 2) {
          const drStart = geo.drawRange.start || 0;
          const drCount = geo.drawRange.count;
          if (drCount === 0 || drCount > minStep) {
            if (!touchedDrawRange.has(geo)) touchedDrawRange.set(geo, { ...geo.drawRange });
            const safeStart = drStart < maxVerts ? drStart : 0;
            const remain = maxVerts - safeStart;
            geo.setDrawRange(safeStart, Math.min(remain, minStep));
          }
        }
      }
      if (obj.isInstancedMesh && (warmupShadows || hasNew || isSwordVfx || needsShadowCompile)) {
        if ((obj.instanceMatrix?.count || 0) > 0 && obj.count !== 1) {
          if (!touchedCount.has(obj)) touchedCount.set(obj, obj.count);
          obj.count = 1;
        }
      }
      if (!hasNew && !isSwordVfx && !needsShadowCompile) return;
      ensureVisibleChain(obj);
      if (obj.frustumCulled) {
        if (!touchedCull.has(obj)) touchedCull.set(obj, true);
        obj.frustumCulled = false;
      }
      if (needsShadowCompile && !obj.castShadow && !isSwordVfx) {
        touchedShadow.set(obj, false);
        obj.castShadow = true;
      }
    });
  }

  try {
    await renderer.compileAsync(scene, camera);
    // WebGPU compileAsync 仅编译主相机管线，不执行阴影通道；若启用 warmupShadows，则在还原远距阴影状态前执行一次轻量阴影预热渲染，
    // 让远距竹林/桃林/静态地形块的 ShadowMaterial 管线及静态区块 GPU 缓冲在 96% 载入期一次预热完毕，彻底杜绝进城突发上传与编译卡顿！
    if (warmupShadows && touchedShadow.size > 0) {
      const shadowLights = [];
      scene.traverse(l => {
        if (l.isLight && l.castShadow && l.shadow) {
          shadowLights.push([l, l.shadow.autoUpdate]);
          l.shadow.needsUpdate = true;
        }
      });
      renderer.render(scene, camera);
      for (let i = 0; i < shadowLights.length; i++) {
        shadowLights[i][0].shadow.needsUpdate = true;
      }
    }
  } catch (err) {
    console.warn('[WebGPU precompileSceneMaterialsAsync] 降级为按需编译:', err?.message || err);
  } finally {
    for (const [obj, prevSh] of touchedShadow.entries()) obj.castShadow = prevSh;
    for (const [geo, prevCounts] of touchedGroups.entries()) {
      for (let g = 0; g < prevCounts.length && g < geo.groups.length; g++) geo.groups[g].count = prevCounts[g];
    }
    for (const [geo, prevDr] of touchedDrawRange.entries()) geo.setDrawRange(prevDr.start, prevDr.count);
    for (const [obj, prevCnt] of touchedCount.entries()) obj.count = prevCnt;
    for (const [obj, prevCull] of touchedCull.entries()) obj.frustumCulled = prevCull;
    for (const [obj, prevVis] of touchedVis.entries()) obj.visible = prevVis;
  }
}

/**
 * 异步后台预编译后挂载的懒加载 GLB 建筑/人物/马车对象（通过 WebGPU 原生 createRenderPipelineAsync 在后台线程编译，
 * 在对象真正切入画卷前离屏完成编译，彻底杜绝疾飞途中偶发 300~2400ms 同步编译冻屏！）
 */
export function precompileObjectAsync(obj) {
  if (!obj || !_activeCompileCtx) return Promise.resolve();
  const { renderer, scene, camera } = _activeCompileCtx;
  if (!renderer || typeof renderer.compileAsync !== 'function') return Promise.resolve();

  let hasNewMat = false;
  obj.traverse?.(o => {
    if (!(o.isMesh || o.isInstancedMesh || o.isSprite || o.isLine)) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (let i = 0; i < ms.length; i++) {
      const tag = getObjCompileTag(o, ms[i]);
      if (tag && !_precompiledMatKeys.has(tag)) hasNewMat = true;
      if (tag && o.castShadow && !_precompiledMatKeys.has(`${tag}|SH:1`)) hasNewMat = true;
    }
  });
  if (!hasNewMat) return Promise.resolve();

  _precompileQueue = _precompileQueue.then(async () => {
    if (!_activeCompileCtx || _activeCompileCtx.renderer !== renderer) return;
    let stillNew = false;
    obj.traverse?.(o => {
      if (!(o.isMesh || o.isInstancedMesh || o.isSprite || o.isLine)) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) {
        const tag = getObjCompileTag(o, ms[i]);
        if (tag && !_precompiledMatKeys.has(tag)) stillNew = true;
        if (tag && o.castShadow && !_precompiledMatKeys.has(`${tag}|SH:1`)) stillNew = true;
      }
    });
    if (!stillNew) return;

    const touchedVis = new Map();
    const touchedCount = [];
    const touchedDrawRange = new Map();
    const touchedGroups = new Map();
    const touchedCull = [];
    const origParent = obj.parent;
    const detachedForCompile = Boolean(origParent && !obj.visible);
    if (detachedForCompile) origParent.remove(obj);

    const ensureLocalVisibleChain = node => {
      let cur = node;
      while (cur) {
        if (!cur.visible && !touchedVis.has(cur)) {
          touchedVis.set(cur, false);
          cur.visible = true;
        }
        if (cur === obj) break;
        cur = cur.parent;
      }
    };

    obj.traverse?.(o => {
      if (!(o.isMesh || o.isInstancedMesh || o.isSprite || o.isLine)) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < ms.length; i++) {
        const tag = getObjCompileTag(o, ms[i]);
        if (tag) {
          _precompiledMatKeys.add(tag);
          if (o.castShadow) _precompiledMatKeys.add(`${tag}|SH:1`);
        }
      }
      if (o.geometry) {
        const geo = o.geometry;
        const maxVerts = geo.index ? geo.index.count : (geo.attributes?.position?.count || 0);
        const minStep = (o.isLine || o.isLineSegments) ? 2 : (o.isPoints ? 1 : 6);
        if (Array.isArray(geo.groups) && geo.groups.length > 1) {
          if (!touchedGroups.has(geo)) {
            touchedGroups.set(geo, geo.groups.map(g => g.count));
            for (let g = 0; g < geo.groups.length; g++) {
              if (geo.groups[g].count > minStep) geo.groups[g].count = minStep;
            }
          }
          if (geo.drawRange && geo.drawRange.count === 0 && maxVerts >= 2) {
            if (!touchedDrawRange.has(geo)) touchedDrawRange.set(geo, { ...geo.drawRange });
            geo.setDrawRange(0, maxVerts);
          }
        } else if (geo.drawRange && maxVerts >= 2) {
          const drStart = geo.drawRange.start || 0;
          const drCount = geo.drawRange.count;
          if (drCount === 0 || drCount > minStep) {
            if (!touchedDrawRange.has(geo)) touchedDrawRange.set(geo, { ...geo.drawRange });
            const safeStart = drStart < maxVerts ? drStart : 0;
            const remain = maxVerts - safeStart;
            geo.setDrawRange(safeStart, Math.min(remain, minStep));
          }
        }
      }
      ensureLocalVisibleChain(o);
      if (o.frustumCulled) {
        touchedCull.push([o, true]);
        o.frustumCulled = false;
      }
      if (o.isInstancedMesh && (o.instanceMatrix?.count || 0) > 0 && o.count !== 1) {
        touchedCount.push([o, o.count]);
        o.count = 1;
      }
    });
    ensureLocalVisibleChain(obj);
    try {
      await renderer.compileAsync(obj, camera, scene);
    } catch {
      /* ignore */
    } finally {
      for (let i = 0; i < touchedCount.length; i++) touchedCount[i][0].count = touchedCount[i][1];
      for (const [geo, prevCounts] of touchedGroups.entries()) {
        for (let g = 0; g < prevCounts.length && g < geo.groups.length; g++) geo.groups[g].count = prevCounts[g];
      }
      for (const [geo, prevDr] of touchedDrawRange.entries()) geo.setDrawRange(prevDr.start, prevDr.count);
      for (let i = 0; i < touchedCull.length; i++) touchedCull[i][0].frustumCulled = touchedCull[i][1];
      for (const [node, prevVis] of touchedVis.entries()) node.visible = prevVis;
      if (detachedForCompile && !obj.parent) origParent.add(obj);
    }
    if (typeof requestAnimationFrame === 'function') {
      await new Promise(r => requestAnimationFrame(r));
    }
  });
  return _precompileQueue;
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
