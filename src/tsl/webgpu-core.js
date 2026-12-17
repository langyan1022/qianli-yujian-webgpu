import * as THREE from 'three/webgpu';
import { threeBuild } from '../engine-build.js';
import { pass, float, Fn, vec3, vec4, select, min, dot, uniform, smoothstep, pmremTexture, renderGroup } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { classifyGPUAdapter } from '../gpu-adapter.js';
import { displayOptions, highDensityAA, renderRatio } from '../display-mode.js';
import { StableLighting } from './stable-lights.js';
import { edgeFilter } from './edge-filter.js';
import { reserveView } from './view-warmup.js';
import { landingView, sendLandingBuffers, withVisibleLeaves } from '../portal/landing-view.js';
import { cloudBanks } from './cloud-banks.js';

// ============================================================================
// Three.js r188dev Native WebGPU Renderer, RenderPipeline (HDR Bloom) & PMREM IBL
// ============================================================================

/**
 * Initializes Three.js r188dev `WebGPURenderer` natively.
 * Automatically utilizes hardware WebGPU (WGSL) when supported, and falls back
 * transparently to Three.js's built-in TSL WebGL2 backend if WebGPU adapter is unavailable.
 */

export async function createSongWebGPURenderer({
  canvas = undefined,
  antialias = true,
  denseComposite = false,
  powerPreference = 'high-performance',
  maxPixelRatio = 2,
  toneMapping = THREE.ACESFilmicToneMapping,
  toneMappingExposure = 1.0,
  shadowMapEnabled = true,
  shadowMapType = THREE.PCFShadowMap,
  forceWebGL = false,
} = {}) {
  const display=displayOptions(globalThis.location?.search);
  const density=globalThis.devicePixelRatio || 1;
  const edges=denseComposite && antialias && !forceWebGL && highDensityAA(
    globalThis.innerWidth,globalThis.innerHeight,renderRatio(density,maxPixelRatio,display.native),display.msaa);
  const params = {
    antialias:antialias && !edges,
    powerPreference,
    forceWebGL,
  };
  if (canvas) params.canvas = canvas;

  const renderer = new THREE.WebGPURenderer(params);
  renderer.lighting = new StableLighting();
  await renderer.init();

  const isWebGPU = Boolean(renderer.backend?.isWebGPUBackend);
  if(isWebGPU)batchSmallUniformWrites(renderer.backend);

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
  renderer.setPixelRatio(renderRatio(dpr,effectiveMaxDpr,display.native && gpu.isDiscrete));
  renderer.useEdgeFilter=edges && isWebGPU;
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
      ...threeBuild(THREE.REVISION),
      isWebGPU,
      backend: isWebGPU ? 'webgpu' : 'webgl2-fallback',
      label: backendLabel,
      gpu,
    };
  }

  return { renderer, isWebGPU, backendLabel, gpu };
}

// ============================================================================
// WebGPU 异步预编译。按着色器布局去重，减少转镜时的同步编译。
// ============================================================================
// r188 issues a queue.writeBuffer for each disjoint dirty range. An
// ordinary camera turn can cause hundreds of 4-16 byte writes. The CPU
// owns the entire uniform block, including alignment gaps. An empty
// range list sends that block in one operation. Never apply to storage
// buffers, large arrays or the WebGL fallback.
export function batchSmallUniformWrites(backend){
  const update=backend.updateBinding;
  if(!backend.isWebGPUBackend||typeof update!=='function')return;
  backend.updateBinding=function(binding){
    if(binding.isUniformsGroup&&binding.updateRanges.length>1&&binding.buffer.byteLength<=512){
      binding.clearUpdateRanges();
    }
    return update.call(this,binding);
  };
}

// Compiling against the canvas would reserve a second full-size HDR
// colour/depth pair in addition to the scene pass (95 MiB at 4K).
// r188 captures the target synchronously before it starts yielding.
const sceneOutputs = new WeakMap();
function compileView(renderer,object,camera,scene,progress) {
  const output=sceneOutputs.get(renderer);
  if(!output || renderer.getRenderTarget?.())return renderer.compileAsync(object,camera,scene,progress);
  const target=output();
  if(!target)return renderer.compileAsync(object,camera,scene,progress);
  const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
  // r188 keys RenderObjects by the nesting depth of their RenderContext.
  // The HDR PassNode runs inside the output quad (depth 1). Only emulate
  // that outer call while compileAsync captures the context synchronously.
  // Other targets, direct draws and already nested calls keep their depth.
  const outer=renderer._callDepth===-1;
  try {
    renderer.setRenderTarget(target);
    if(outer)renderer._callDepth=0;
    return renderer.compileAsync(object,camera,scene,progress);
  } finally {
    if(outer)renderer._callDepth=-1;
    renderer.setRenderTarget(null,face,level);
  }
}

let _activeCompileCtx = null;
const _precompiledMatKeys = new Set();
let _precompileQueue = Promise.resolve();

export function supportsModelBlocks(renderer=_activeCompileCtx?.renderer) {
  return renderer?.backend?.isWebGPUBackend && renderer.hasFeature?.('texture-compression-bc');
}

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

function instanceLayout(object) {
  const matrix=object?.instanceMatrix;
  if (!matrix) return '-';
  // Three r188 Instance.js normally binds reference attributes. Only the
  // fallback for geometry that exceeds eight vertex buffers bakes a size.
  const inputs = Object.keys(object.geometry.attributes).length + 1 + Number(!!object.instanceColor);
  if (_activeCompileCtx?.renderer.isRenderer && inputs <= 8) {
    return matrix.isStorageInstancedBufferAttribute ? 'rs' : 'ra';
  }
  const capacity = Math.max(1, matrix.count);
  if (matrix.isStorageInstancedBufferAttribute) return 's' + capacity;
  // Instance.js emits a fixed-size array<mat4x4f, N> in the UBO path.
  // The draw count changes with visibility, the declared capacity does not.
  const limit = _activeCompileCtx?.renderer.backend?.device?.limits?.maxUniformBufferBindingSize ?? 65536;
  return capacity * 64 <= limit ? 'u' + capacity : 'a';
}

function getObjCompileTag(obj, mat) {
  const mTag = getMatCompileTag(mat);
  if (!mTag) return null;
  const geo = obj?.geometry;
  // GLB colour channels, skin indices and instance streams can differ
  // from the boot samples even when the attribute names are identical.
  const attrNames = geo?.attributes ? Object.keys(geo.attributes).sort().map(key=>{
    const a=geo.attributes[key];
    return [key,a.itemSize,a.array?.constructor.name,+!!a.normalized,
      a.data?.stride||0,a.offset||0,a.meshPerAttribute||0].join(':');
  }).join(',') : '';
  const idxBits = geo?.index ? (geo.index.array instanceof Uint32Array ? 32 : 16) : 0;
  const morphCnt = geo?.morphAttributes?.position?.length || 0;
  const morphNormals = geo?.morphAttributes?.normal?.length || 0;
  const hasMorphTex = Boolean(obj?.morphTexture);
  // Instanced morph nodes bind the mesh's own weights and vertex atlas.
  // A representative compiles the GPU pipeline but cannot warm the next
  // mesh's object-specific node state, even with identical material keys.
  // Walkers share the build but still need to stage their own atlas and
  // instance buffer before a whole village switches over in a single draw.
  const owner = (hasMorphTex || obj?.walkCycle) && obj.isInstancedMesh ? '|O:'+obj.id : '';
  // Three.js WebGPU MorphNode 将几何顶点数编入 WGSL 顶点着色器常量，需按顶点数区分不同 Morph 原型！
  const morphVerts = hasMorphTex ? (geo?.attributes?.position?.count || 0) : 0;
  const hasInstCol = Boolean(obj?.instanceColor);
  const instKind = instanceLayout(obj);
  const bones = obj?.skeleton?.bones?.length || 0;
  const recvSh = obj?.receiveShadow ? 1 : 0;
  const texSamp = mat.map ? `${mat.map.minFilter}:${mat.map.magFilter}:${mat.map.wrapS}:${mat.map.wrapT}` : '0';
  const mapSig = `${mat.map ? 1 : 0}${mat.normalMap ? 1 : 0}${mat.roughnessMap ? 1 : 0}${mat.metalnessMap ? 1 : 0}${mat.bumpMap ? 1 : 0}${mat.alphaMap ? 1 : 0}${mat.vertexColors ? 1 : 0}${mat.transparent ? 1 : 0}${mat.side ?? 0}`;
  const stream = obj?.instanceMatrix?.usage??0;
  return `${mTag}|U:${stream}:${obj?.instanceColor?.usage??0}|${mapSig}|T:${texSamp}|A:${attrNames}|X:${idxBits}|M:${morphCnt}:${morphVerts}:${morphNormals}|I:${instKind}|IC:${hasInstCol ? 1 : 0}|S:${obj?.isSkinnedMesh ? 1 : 0}:${bones}|R:${recvSh}|L:${obj?.isLine ? 1 : 0}|P:${obj?.isPoints ? 1 : 0}${owner}`;
}

/**
 * 启动期统一异步预编译全场景 + 全特效 + 阴影通道管线（修复旧版 drawRange=0、视锥外漏编与远距 castShadow=false 漏编译问题！）
 */
export async function precompileSceneMaterialsAsync(renderer, scene, camera, roots = [], { warmupShadows = false, visibleRoot = null, sampleStatic = false, onProgress = null } = {}) {
  if (!renderer || typeof renderer.compileAsync !== 'function' || !scene || !camera) return;
  const seenMats = new Set();
  const seenShadowKeys = new Set();
  const touchedVis = new Map();
  const touchedCount = new Map();
  const touchedDrawRange = new Map();
  const touchedGroups = new Map();
  const touchedShadow = new Map();
  const touchedCull = new Map();
  const staticLayouts = sampleStatic && !warmupShadows ? new Set() : null;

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

  const scanList = visibleRoot ? [...roots, visibleRoot] : roots.length > 0 ? roots : [scene];
  for (let ri = 0; ri < scanList.length; ri++) {
    const rootNode = scanList[ri];
    if (!rootNode?.traverse) continue;
    // Include off-axis scenery close to the spawn point, keeping the world's
    // existing distance cull. Explicit hero/VFX roots still include hidden states.
    const visit = rootNode === visibleRoot ? 'traverseVisible' : 'traverse';
    rootNode[visit](obj => {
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
        // r188 uploads the entire geometry for every mesh it projects
        // during compileAsync, even with a six-index draw range. In the
        // capital, sample one leaf per exact material and vertex layout.
        // Leave multi-material, animated, instanced and explicit warmups
        // alone. The first real draw uses the actual street visibility.
        if (staticLayouts && tag && rootNode===visibleRoot && obj.isMesh &&
            !obj.isInstancedMesh && !obj.isSkinnedMesh && !obj.morphTargetInfluences &&
            !obj.children.length && !Array.isArray(obj.material) && m.visible &&
            obj.layers.test(camera.layers) && !touchedVis.has(obj) && !touchedCull.has(obj)) {
          const layout=m.uuid+'|'+tag;
          if (staticLayouts.has(layout)) {
            touchedVis.set(obj,true);
            obj.visible=false;
            return;
          }
          staticLayouts.add(layout);
          hasNew=true;
        }
        if (tag && !seenMats.has(tag)) {
          seenMats.add(tag);
          hasNew = true;
        }
        if (tag && mayCastShadow && !m.transparent && !seenShadowKeys.has(tag)) {
          seenShadowKeys.add(tag);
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
    await compileView(renderer,scene,camera,null,onProgress);
    if (_activeCompileCtx?.renderer === renderer) {
      for (const tag of seenMats) _precompiledMatKeys.add(tag);
      for (const tag of seenShadowKeys) _precompiledMatKeys.add(`${tag}|SH:1`);
    }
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
    console.warn('[WebGPU precompileSceneMaterialsAsync] 降级为按需编译', err?.stack || err);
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

// Serialise camera cuts with the streamed characters below. Their warmup
// temporarily changes culling, attachment and draw ranges.
export function reserveScrollMaterials(world,camera,radius=480) {
  // The opening panorama looks from 460 m behind the actual start point.
  return reserveView(world.root,camera,getObjCompileTag,radius,world.player?.position);
}

// Only the prediction uses this coarser key. A street can have dozens
// of separate material UUIDs for paint colours and shop signs using the
// same vertex and texture layout. Never store this key in Three's cache
// or suppress compilation for the real view (including custom nodes).
function landingFamily(tag,mat) {
  if (!tag.startsWith('uuid:')) return tag;
  const key=mat.type+'|'+mat.name+'|'+(mat.alphaTest>0)+'|'+mat.blending;
  return key+tag.slice(tag.indexOf('|U:'));
}

// Start after the destination is chosen. Capturing a short list of leaves
// needs neither a second 4K render target nor a temporary camera change.
export async function prepareLanding(renderer,scene,camera,root,target,active,paint) {
  const resident=renderer.info?.memoryMap;
  if (!renderer.backend?.isWebGPUBackend || !renderer.compileAsync || !resident) return;
  await paint();
  if (!active()) return;
  const meshes=landingView(root,target,camera.aspect,resident);
  if (!meshes.length) return;
  const samples=new Map();
  for (const mesh of meshes) {
    if (mesh.children.length) continue;
    const tag=getObjCompileTag(mesh,mesh.material);
    if (_precompiledMatKeys.has(tag)) continue;
    const family=landingFamily(tag,mesh.material);
    const old=samples.get(family);
    if (!old || old.geometry.attributes.position.count>mesh.geometry.attributes.position.count) {
      samples.set(family,mesh);
    }
  }
  // r188 snapshots each list before yielding. The landing shot must
  // not queue behind the separate stream of offscreen actor imports.
  const materials=withVisibleLeaves(samples.values(),group=>compileView(renderer,group,camera,scene));
  await Promise.all([materials,sendLandingBuffers(renderer,meshes,active,paint)]);
}

// Only the real landing camera knows about compacted willow rows,
// moving carts, shared house meshes and scenery beyond the map edge.
// Catch their missing pipelines before the first visible view.
export async function prepareLandingCamera(renderer,scene,camera,world) {
  if (!renderer.backend?.isWebGPUBackend || !renderer.compileAsync) return;
  // ReflectorNode.updateBefore would otherwise render the entire river
  // synchronously, including the shaders we are about to warm.
  world.setWaterMirrorEnabled(false);
  try {
    await compileView(renderer,scene,camera);
  } finally {
    world.setWaterMirrorEnabled(true);
  }
}

export function prepareVisitMaterials(renderer, scene, camera, world, onProgress) {
  const run=async()=>{
    if (!renderer.backend?.isWebGPUBackend || !renderer.compileAsync) return;
    const restore=reserveScrollMaterials(world,camera,395);
    world.setWaterMirrorEnabled(false);
    try {
      await compileView(renderer,scene,camera,null,onProgress);
      await world.paddyMirror?.prepare?.(renderer,camera);
    } catch(err) {
      console.warn('[WebGPU] 到达后按需准备近景',err);
    } finally {
      restore();
      world.setWaterMirrorEnabled(true);
    }
  };
  _precompileQueue=_precompileQueue.then(run,run);
  return _precompileQueue;
}

/**
 * 异步后台预编译后挂载的懒加载 GLB 人物/马车对象（通过 WebGPU 原生 createRenderPipelineAsync 在后台线程编译，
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
    const compiled = new Set();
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
          compiled.add(tag);
          if (o.castShadow) compiled.add(`${tag}|SH:1`);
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
      await compileView(renderer,obj,camera,scene);
      if (_activeCompileCtx?.renderer === renderer) {
        for (const tag of compiled) _precompiledMatKeys.add(tag);
      }
    } catch {
      // A failed variant stays eligible for a later warmup.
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

// Use the same colour and depth attachments for the entire frame. The two
// post effects never submit geometry again or add a normal pre-pass.
export function createSongRenderPipeline(
  renderer,scene,camera,{
    bloomStrength=.16,bloomRadius=.38,bloomThreshold=1.19,
    enabled=true,available=renderer?.backend?.isWebGPUBackend===true,
  }={},
){
  let active=Boolean(enabled);
  let renderPipeline=null,bloomNode=null,scenePass=null,contact=null,filter=null;
  const strength=uniform(.738),withVeil=uniform(0);
  const pixels=new THREE.Vector2();
  // Depth and scene colour always stay at the selected resolution. Limit
  // only the soft, spatially filtered passes to their 1440p working set.
  // Keep ratios fixed between resizes: no reallocations on a slow frame.
  function sizeEffects(){
    renderer.getDrawingBufferSize?.(pixels);
    const scale=Math.min(1,Math.sqrt(3_686_400/Math.max(1,pixels.x*pixels.y)));
    contact.resolutionScale=.5*scale;
    bloomNode.setResolutionScale(scale/3);
  }
  sceneOutputs.set(renderer,()=>{
    if(!active||!available)return;
    prepare();
    return scenePass?.renderTarget;
  });
  function prepare(){
    if(renderPipeline||!available)return;
    try{
      renderPipeline=new THREE.RenderPipeline(renderer);
      // Match the linear HDR target used by compileAsync. Three includes the
      // colour space in WebGPU pipeline keys even for linear colour buffers.
      scenePass=pass(scene,camera,{colorSpace:THREE.ColorManagement.workingColorSpace});
      scenePass.renderTarget.samples=renderer.samples??0;
      const colour=scenePass.getTextureNode('output');
      const depth=scenePass.getTextureNode('depth');
      const viewDepth=scenePass.getViewZNode().negate();
      // Protect the bloom pyramid from non-finite highlights without
      // turning bright windows or the solar disc into black pixels.
      const safe=Fn(()=>{
        const finite=c=>select(c.greaterThanEqual(0).and(c.lessThan(65504)),min(c,12),float(0));
        return vec4(finite(colour.r),finite(colour.g),finite(colour.b),colour.a);
      })();
      contact=ao(depth,null,camera);
      // GTAO gathers the nearest depth at each tap. Retain all twelve
      // horizon samples and both bilateral passes at high density.
      contact.samples.value=12;
      contact.radius.value=.774;
      contact.thickness.value=.428;
      contact.distanceFallOff.value=1.47;
      contact.scale.value=1.36;
      filter=denoise(contact.getTextureNode(),{depth,camera,quality:'fast'});
      filter.iterations=2;
      const term=filter.getTextureNode().r;
      const occlusion=select(term.greaterThanEqual(0).and(term.lessThanEqual(1)),term,float(1));
      const farMask=smoothstep(14,76,viewDepth).oneMinus();
      // Reduce darkening on sunlit surfaces and preserve emissive details.
      const luminance=dot(safe.rgb,vec3(.213,.715,.072));
      const direct=smoothstep(.16,1.25,luminance);
      const indirect=direct.mul(.88).oneMinus();
      // The half-float pass carries visible apparition coverage above
      // alpha 1. GTAO sees the tree or railing BEHIND it. Let that
      // shadow affect only the transmitted portion of the background.
      const veil=smoothstep(1.0,1.792,safe.a).mul(withVeil);
      const loss=occlusion.oneMinus().mul(strength).mul(farMask).mul(indirect).mul(veil.oneMinus());
      const surface=renderer.useEdgeFilter ? edgeFilter(colour,safe) : safe;
      const shaded=surface.rgb.mul(loss.oneMinus());
      const bloomInput=vec4(min(safe.rgb,vec3(3.5)),safe.a);
      bloomNode=bloom(bloomInput,bloomStrength,bloomRadius,bloomThreshold);
      sizeEffects();
      const air=cloudBanks(camera,depth,shaded.add(bloomNode.rgb));
      renderPipeline.outputNode=vec4(air,safe.a.min(1));
    }catch(err){
      console.warn('[WebGPU RenderPipeline] using direct rendering:',err);
      dispose();
      available=false;
    }
  }
  function dispose(){
    renderPipeline?.dispose();
    bloomNode?.dispose();
    filter?.dispose();
    contact?.dispose();
    scenePass?.dispose();
    renderPipeline=bloomNode=contact=filter=scenePass=null;
  }
  return {
    get renderPipeline(){return renderPipeline;},
    get bloomNode(){return bloomNode;},
    get scenePass(){return scenePass;},
    get contact(){return contact;},
    get filter(){return filter;},
    strength,
    isActive:()=>active&&renderPipeline!==null,
    setBloom({strength,radius,threshold}={}){
      bloomStrength=strength??bloomStrength;
      bloomRadius=radius??bloomRadius;
      bloomThreshold=threshold??bloomThreshold;
      if(!bloomNode)return;
      bloomNode.strength.value=bloomStrength;
      bloomNode.radius.value=bloomRadius;
      bloomNode.threshold.value=bloomThreshold;
    },
    setEnabled(next){active=Boolean(next);},
    releaseTargets(){
      // Resize GPU attachments only. The nodes resize from the drawing
      // buffer on the first return frame; retain cached shader pipelines.
      scenePass?.setSize(2,2);
      contact?.setSize(2,2);
      filter?.setSize(2,2);
      // Leave one texel in the smallest level of the bloom pyramid.
      bloomNode?.setSize(64,64);
    },
    render(veilVisible=false){
      if(active&&available){
        withVeil.value=veilVisible===true?1:0;
        prepare();
        if(renderPipeline){
          sizeEffects();
          renderPipeline.render();
          return;
        }
      }
      renderer.render(scene,camera);
    },
    dispose,
  };
}

// The default scene intensity is an object uniform because individual
// materials may supply their own envMap. Keep that path intact for them.
// The time of day only scales the shared sky. Updating one render uniform
// avoids rewriting every stone, beam and tile when the light changes.
export function skyReflection(scene){
  const strength=uniform(scene.environmentIntensity).setGroup(renderGroup);
  function setMap(map){
    // The material observer checks texture versions, which can both be
    // zero for different targets. Rebind a *new* map through the scene
    // node key. The normal time cycle reuses the same texture and shader.
    if(scene.environment===map&&scene.environmentNode)return;
    scene.environmentNode=pmremTexture(map).mul(strength);
    scene.environment=map;
    scene.environmentIntensity=1;
  }
  return {strength,setMap};
}

// Cities capture the changing sky repeatedly. Keep the six source faces,
// blur filters and output cube alive between captures. A new target would
// invalidate the environment bindings for every PBR draw in the city.
export function createSkyBaker(renderer, skyMaterial) {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), skyMaterial);
  dome.frustumCulled = false;
  scene.add(dome);
  let pmrem = null;
  return {
    bake({ sigma = 0.035, near = 0.1, far = 2000, renderTarget = null } = {}) {
      if (!renderer || typeof THREE.PMREMGenerator !== 'function') return null;
      try {
        pmrem ??= new THREE.PMREMGenerator(renderer);
        return pmrem.fromScene(scene, sigma, near, far, { renderTarget });
      } catch (err) {
        console.warn('[WebGPU PMREM] Skipped IBL bake:', err);
        return null;
      }
    },
    dispose() {
      pmrem?.dispose();
      pmrem = null;
      dome.geometry.dispose();
    },
  };
}

// The main landscape bakes once, so only retain the filtered cube.
export function bakeSkyPMREM(renderer, skyMaterial, options) {
  const baker = createSkyBaker(renderer, skyMaterial);
  try {
    return baker.bake(options);
  } finally {
    baker.dispose();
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
