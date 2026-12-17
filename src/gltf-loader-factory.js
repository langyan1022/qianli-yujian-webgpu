import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

let sharedDracoLoader = null;

/**
 * 创建统一配置的 GLTFLoader，自动挂载本地 public/draco/ WASM 解码器，
 * 同时无缝兼容未压缩与 KHR_draco_mesh_compression 压缩的宋代人物/车马/生灵 GLB 资产。
 */
export function createSongGLTFLoader() {
  const loader = new GLTFLoader();
  if (typeof window !== 'undefined') {
    if (!sharedDracoLoader) {
      sharedDracoLoader = new DRACOLoader();
      sharedDracoLoader.setDecoderPath('./draco/');
    }
    loader.setDRACOLoader(sharedDracoLoader);
  }
  return loader;
}

/**
 * 异步离屏降采样 GLB 材质贴图（通过 createImageBitmap 在后台线程缩放到合理分辨率并释放原大图）。
 * WebGPU 中大量 2048×2048 PBR 贴图会撑爆 GPU 显存（1GB+）并诱发纹理突发上传卡顿，
 * 降为 albedo 768px / normal 512px / ORM 256px 后视觉几乎无损而显存直降 7~60 倍。
 * @param {object|Array} target - GLTF scene、Material、Material[] 或 Texture
 * @param {{ mapMax?: number, normMax?: number, ormMax?: number, beforeResize?: () => Promise<void> }} [opts]
 */
export async function downscaleMaterialTextures(target, opts = {}) {
  if (!target || typeof createImageBitmap !== 'function') return;
  const mapMax = opts.mapMax ?? 768;
  const normMax = opts.normMax ?? 512;
  const ormMax = opts.ormMax ?? 256;

  // 记录每张唯一 Texture 所需的最大分辨率上限
  const texCaps = new Map();
  const seenMats = new Set();

  const registerTex = (tex, cap) => {
    if (!tex || !tex.isTexture || !tex.image || tex.isCompressedTexture) return;
    const prev = texCaps.get(tex);
    if (prev === undefined || cap > prev) texCaps.set(tex, cap);
  };

  const visitMat = m => {
    if (!m || seenMats.has(m)) return;
    seenMats.add(m);
    if (m.isTexture) {
      registerTex(m, mapMax);
      return;
    }
    registerTex(m.map, mapMax);
    registerTex(m.emissiveMap, mapMax);
    registerTex(m.sheenColorMap, mapMax);
    registerTex(m.specularColorMap, mapMax);
    registerTex(m.normalMap, normMax);
    registerTex(m.clearcoatNormalMap, normMax);
    registerTex(m.bumpMap, normMax);
    registerTex(m.roughnessMap, ormMax);
    registerTex(m.metalnessMap, ormMax);
    registerTex(m.aoMap, ormMax);
    registerTex(m.alphaMap, ormMax);
    registerTex(m.displacementMap, ormMax);
  };

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) visitMat(target[i]);
  } else if (target.isTexture || target.isMaterial) {
    visitMat(target);
  } else if (typeof target.traverse === 'function') {
    target.traverse(obj => {
      const ms = obj.material;
      if (!ms) return;
      if (Array.isArray(ms)) {
        for (let i = 0; i < ms.length; i++) visitMat(ms[i]);
      } else {
        visitMat(ms);
      }
    });
  } else if (target.material) {
    const ms = Array.isArray(target.material) ? target.material : [target.material];
    for (let i = 0; i < ms.length; i++) visitMat(ms[i]);
  }

  if (texCaps.size === 0) return;

  const resizedCache = new Map(); // `${srcId}|${rw}x${rh}|${premul}` -> Promise<ImageBitmap|null>
  const srcImgToId = new WeakMap();
  let nextSrcId = 1;
  const oldBitmaps = new Set();
  const activeImgs = new Set();

  for (const [tex, cap] of texCaps.entries()) {
    const img = tex.image;
    const prevCap = tex.userData?._songDownscaledMax;
    if (prevCap && prevCap <= cap) {
      activeImgs.add(img);
      continue;
    }
    const w = img?.width || img?.naturalWidth || 0;
    const h = img?.height || img?.naturalHeight || 0;
    const maxDim = Math.max(w, h);
    if (maxDim <= cap || maxDim < 8) {
      if (!tex.userData) tex.userData = {};
      tex.userData._songDownscaledMax = cap;
      activeImgs.add(img);
      continue;
    }

    const scale = cap / maxDim;
    const rw = Math.max(4, Math.round(w * scale));
    const rh = Math.max(4, Math.round(h * scale));
    const premul = tex.premultiplyAlpha ? 1 : 0;

    let srcId = srcImgToId.get(img);
    if (!srcId) {
      srcId = nextSrcId++;
      srcImgToId.set(img, srcId);
    }
    const cacheKey = `${srcId}|${rw}x${rh}|${premul}`;
    let resizedPromise = resizedCache.get(cacheKey);
    if (!resizedPromise) {
      if (opts.beforeResize) await opts.beforeResize();
      const bitmapOpts = {
        resizeWidth: rw,
        resizeHeight: rh,
        resizeQuality: 'medium',
        colorSpaceConversion: 'none',
        ...(premul ? {} : { premultiplyAlpha: 'none' }),
      };
      resizedPromise = createImageBitmap(img, bitmapOpts).catch(() => null);
      resizedCache.set(cacheKey, resizedPromise);
    }

    const resized = await resizedPromise;
    if (resized) {
      if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
        oldBitmaps.add(img);
      }
      tex.image = resized;
      tex.needsUpdate = true;
      if (!tex.userData) tex.userData = {};
      tex.userData._songDownscaledMax = cap;
      activeImgs.add(resized);
    } else {
      activeImgs.add(img);
    }
  }

  for (const oldImg of oldBitmaps) {
    if (!activeImgs.has(oldImg) && typeof oldImg.close === 'function') {
      try { oldImg.close(); } catch { /* ignore */ }
    }
  }
}
