import * as THREE from 'three/webgpu';
import { carvedLimestone } from './tsl/carved-limestone.js';
import {modelBlocks} from './tsl/surface-blocks.js';
import {supportsModelBlocks} from './tsl/webgpu-core.js';
import { createSongGLTFLoader, downscaleMaterialTextures } from './gltf-loader-factory.js';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
import { readSculptureDetail, sculptureMask, sculptureLevels } from './world/sculpture-detail.js';
import { precompileObjectAsync } from './tsl/webgpu-core.js';
import { waitForAsyncBootGate } from './instanced-morph-pipeline.js';

// ============================================================================
// 北宋佛道名刹「博物馆级 3D PBR 精雕神像资产管线」 (src/song-statue-assets.js)
// ----------------------------------------------------------------------------
// 收录经 Blender 5.2 减面/归一化/WebP+Draco 压缩的 5 尊写实 3D 神像：
//   - zhenwu           : 真武大帝 · 荡魔天尊（黑袍执剑、足踏龟蛇、金童玉女、青铜香案）
//   - sanqing-imperial : 皇家彩塑三清尊神坛（元始捧珠、灵宝执如意、道德执太极扇 + 左右护法）
//   - sanqing-mountain : 名山古朴三清尊神坛（古朴石刻/泥塑三清与护法长灯）
//   - shakyamuni-triad : 释迦牟尼一佛二弟子（释尊施无畏印 + 迦叶阿难侍立 + 八角须弥座）
//   - shakyamuni-solo  : 释迦牟尼单尊坐佛（双层莲台 + 博山香炉烛台）
// 浏览器端按需单次加载、共享 Geometry/Material 并经 precompileObjectAsync 预编译，
// 零显存翻倍、零首帧编译卡顿；Node 单测环境自动安全跳过并保留程序化神像回退！
// ============================================================================

export const SONG_STATUE_MANIFEST = Object.freeze({
  zhenwu: Object.freeze({
    url: './assets/statues/statue-zhenwu.glb?v=1',
    label: '真武大帝',
  }),
  'sanqing-imperial': Object.freeze({
    url: './assets/statues/statue-sanqing-imperial.glb?v=1',
    label: '皇家三清尊神',
  }),
  'hall-attendant': Object.freeze({
    url: './assets/statues/statue-hall-attendant.glb?v=1',
    label: '灵官殿彩塑护法',
    compact: true,
    materialFrom: 'sanqing-imperial',
  }),
  'sanqing-mountain': Object.freeze({
    url: './assets/statues/statue-sanqing-mountain.glb?v=1',
    label: '名山三清尊神',
  }),
  'shakyamuni-triad': Object.freeze({
    url: './assets/statues/statue-shakyamuni-triad.glb?v=1',
    label: '释迦牟尼一佛二弟子',
  }),
  'shakyamuni-solo': Object.freeze({
    url: './assets/statues/statue-shakyamuni-solo.glb?v=1',
    label: '释迦牟尼佛',
  }),
  'gate-lion-curl': Object.freeze({
    url: './assets/statues/statue-gate-lion-curl.glb?v=1',
    label: '宣德门卷鬃石狮', limestone:true,
  }),
  'gate-lion-flow': Object.freeze({
    url: './assets/statues/statue-gate-lion-flow.glb?v=1',
    label: '宣德门顺鬃石狮', limestone:true,
  }),
  'plaza-sage': Object.freeze({
    url: './assets/statues/statue-plaza-sage.glb?v=1',
    materialFrom: 'confucius',
    label: '礼乐台石像',
  }),
  confucius: Object.freeze({
    url: './assets/statues/statue-confucius.glb?v=1',
    label: '至圣先师孔子',
  }),
  yanzi: Object.freeze({
    url: './assets/statues/statue-yanzi.glb?v=1',
    label: '复圣颜子',
  }),
  zengzi: Object.freeze({
    url: './assets/statues/statue-zengzi.glb?v=1',
    label: '宗圣曾子',
  }),
  zisi: Object.freeze({
    url: './assets/statues/statue-zisi.glb?v=1',
    label: '述圣子思',
  }),
  mengzi: Object.freeze({
    url: './assets/statues/statue-mengzi.glb?v=1',
    label: '亚圣孟子',
  }),
});

const statueCache = new Map();
const mountStats = { requested: 0, mounted: 0, transitions: 0, failed: 0, byKey: {}, lastError: null };
let _precompileChain = Promise.resolve();
let _activeLoads = 0;
const _loadWaiters = [];
function acquireLoadSlot() {
  if (_activeLoads < 2) {
    _activeLoads++;
    return Promise.resolve();
  }
  return new Promise(res => _loadWaiters.push(res));
}
function releaseLoadSlot() {
  const next = _loadWaiters.shift();
  if (next) next();
  else _activeLoads = Math.max(0, _activeLoads - 1);
}
const _culledStatues = [];
const _tmpStatuePos = new THREE.Vector3();
let _lastStatueVx = NaN;
let _lastStatueVz = NaN;

export function updateStatueVisibility(vx, vz, force = false) {
  if (!Number.isFinite(vx) || !Number.isFinite(vz) || _culledStatues.length === 0) return;
  if (!force && Number.isFinite(_lastStatueVx) && (vx - _lastStatueVx) ** 2 + (vz - _lastStatueVz) ** 2 < 256) {
    return;
  }
  _lastStatueVx = vx;
  _lastStatueVz = vz;
  for (let i = 0; i < _culledStatues.length; i++) {
    const s = _culledStatues[i];
    if (!s.socket) continue;
    const dx = s.wx - vx;
    const dz = s.wz - vz;
    const vis = (dx * dx + dz * dz) <= s.maxDistSq;
    if (s.socket.visible !== vis) s.socket.visible = vis;
  }
}

function yieldNextFrame() {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise(resolve => {
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}

export function getMountedStatueStats() {
  return {
    requested: mountStats.requested,
    mounted: mountStats.mounted,
    transitions: mountStats.transitions,
    failed: mountStats.failed,
    byKey: { ...mountStats.byKey },
    lastError: mountStats.lastError,
  };
}

if (typeof window !== 'undefined') {
  window.__songStatueStats = getMountedStatueStats;
}

function upgradeStatueMaterial(srcMat) {
  if (!srcMat) {
    return new SongStandardNodeMaterial({ color: 0xcfa44e, roughness: 0.45, metalness: 0.35 });
  }
  if (srcMat.map) {
    srcMat.map.colorSpace = THREE.SRGBColorSpace;
    srcMat.map.anisotropy = 4;
    srcMat.map.needsUpdate = true;
  }
  const hasMap = Boolean(srcMat.map);
  const hasNorm = Boolean(srcMat.normalMap);
  const hasRough = Boolean(srcMat.roughnessMap);
  const hasMetal = Boolean(srcMat.metalnessMap);
  const hasAo = Boolean(srcMat.aoMap);
  const mat = new SongStandardNodeMaterial({
    color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
    map: srcMat.map || null,
    normalMap: srcMat.normalMap || null,
    normalScale: srcMat.normalScale ? srcMat.normalScale.clone() : new THREE.Vector2(1.0, 1.0),
    roughnessMap: srcMat.roughnessMap || null,
    metalnessMap: srcMat.metalnessMap || null,
    aoMap: srcMat.aoMap || null,
    metalness: hasMetal ? (srcMat.metalness ?? 1.0) : Math.min(0.45, srcMat.metalness ?? 0.12),
    roughness: hasRough ? (srcMat.roughness ?? 1.0) : Math.max(0.32, Math.min(0.85, srcMat.roughness ?? 0.56)),
    // 室内殿堂光线偏柔，给予微弱自发光漫反射托底（0.09），令神像面容金装在殿内烛火下层次通透不发黑！
    emissive: hasMap ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    emissiveMap: srcMat.map || null,
    emissiveIntensity: hasMap ? 0.09 : 0.0,
    side: THREE.FrontSide,
  });
  mat.customProgramCacheKey = () => `statue-pbr-${hasMap ? 1 : 0}${hasNorm ? 1 : 0}${hasRough ? 1 : 0}${hasMetal ? 1 : 0}${hasAo ? 1 : 0}`;
  mat.needsUpdate = true;
  return sculptureMask(mat);
}

export function createStatueWarmupGroup(dummyTex, dummyNormTex) {
  const g = new THREE.Group();
  g.name = 'async-warmup-statues';
  const makeIdxGeo = (idx32 = false) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    geo.setIndex(idx32 ? new THREE.Uint32BufferAttribute([0, 1, 2], 1) : [0, 1, 2]);
    return geo;
  };
  const fullMat = upgradeStatueMaterial({
    color: new THREE.Color(0xffffff),
    map: dummyTex,
    normalMap: dummyNormTex,
    roughnessMap: dummyTex,
    metalnessMap: dummyTex,
  });
  const m32 = new THREE.Mesh(makeIdxGeo(true), fullMat);
  m32.castShadow = false;
  m32.receiveShadow = true;
  m32.frustumCulled = false;
  const m16 = new THREE.Mesh(makeIdxGeo(false), fullMat);
  m16.castShadow = false;
  m16.receiveShadow = true;
  m16.frustumCulled = false;
  const liteMat = upgradeStatueMaterial({
    color: new THREE.Color(0xffffff),
    map: dummyTex,
    normalMap: dummyNormTex,
  });
  const mLite = new THREE.Mesh(makeIdxGeo(false), liteMat);
  mLite.castShadow = false;
  mLite.receiveShadow = true;
  mLite.frustumCulled = false;
  g.add(m32, m16, mLite);
  return g;
}

export function loadSongStatueAsset(key) {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const spec = SONG_STATUE_MANIFEST[key];
  if (!spec) return Promise.resolve(null);
  if (statueCache.has(key)) return statueCache.get(key);

  const p = (async () => {
    await waitForAsyncBootGate();
    // Resolve the shared atlas before occupying a model load slot. Otherwise
    // several dependants could all hold a slot while waiting on their source.
    let atlas;
    if (spec.materialFrom) {
      const source = await loadSongStatueAsset(spec.materialFrom);
      source?.template.traverse(o => {
        if (!atlas && o.isMesh && o.material?.map) atlas = o.material;
      });
      if (!atlas) {
        mountStats.lastError = 'statue-atlas:' + spec.materialFrom;
        return null;
      }
    }
    await acquireLoadSlot();
    try {
      await yieldNextFrame();
      const topology = spec.compact ? null : fetch('./assets/statues/tiers/'+key+'.bin?v=1')
        .then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
      const rawAsset = await new Promise(resolve => {
        const loader = createSongGLTFLoader();
        if(key==='confucius' && supportsModelBlocks())modelBlocks(loader,'sage');
        loader.load(
          spec.url,
          gltf => resolve({ ok: true, gltf }),
          undefined,
          err => resolve({ ok: false, err }),
        );
      });
      if (!rawAsset.ok) {
        mountStats.lastError = `load:${key}:${rawAsset.err?.message || rawAsset.err}`;
        return null;
      }
      const root = rawAsset.gltf.scene || rawAsset.gltf.scenes?.[0];
      if (!root) {
        mountStats.lastError = `empty-gltf:${key}`;
        return null;
      }
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const invH = size.y > 1e-4 ? (1.0 / size.y) : 1.0;
      let meshCount = 0;
      root.traverse(obj => {
        if (!obj.isMesh || !obj.geometry) return;
        if (!obj.geometry.attributes.normal) obj.geometry.computeVertexNormals();
        obj.material = spec.limestone ? sculptureMask(carvedLimestone()) : atlas ?? (Array.isArray(obj.material)
          ? obj.material.map(upgradeStatueMaterial)
          : upgradeStatueMaterial(obj.material));
        obj.castShadow = false;
        obj.receiveShadow = true;
        obj.userData.noConsolidate = true;
        meshCount++;
      });
      if (!meshCount) {
        mountStats.lastError = `no-mesh:${key}`;
        return null;
      }

      const lower=meshCount===1&&topology
        ? readSculptureDetail(await topology,root.getObjectByProperty('isMesh',true).geometry) : null;
      const template = new THREE.Group();
      template.name = `statue-template-${key}`;
      root.scale.multiplyScalar(invH);
      root.position.set(
        -center.x * invH,
        -box.min.y * invH,
        -center.z * invH,
      );
      root.updateMatrix();
      template.add(root);

      // The outdoor carving shares the indoor model's original atlas.
      // Preserve the 2K colour and normals on the 99-metre landmark.
      if (!atlas) await downscaleMaterialTextures(root, key === 'confucius'
        ? { mapMax: 2048, normMax: 2048, ormMax: 1024 }
        : key === 'sanqing-imperial'
        ? { mapMax: 1536, normMax: 1536, ormMax: 512 }
        : { mapMax: 768, normMax: 512, ormMax: 256 });
      await yieldNextFrame();
      await (_precompileChain = _precompileChain.then(() => precompileObjectAsync(template)).catch(() => {}));
      return {
        key,
        template, lower,
        dims: {
          x: size.x * invH,
          y: 1.0,
          z: size.z * invH,
        },
      };
    } catch (err) {
      mountStats.lastError = `parse:${key}:${err?.message || err}`;
      return null;
    } finally {
      releaseLoadSlot();
    }
  })();

  statueCache.set(key, p);
  return p;
}

/**
 * 在佛寺/道观大殿内挂载 3D 精雕 PBR 神像（自动按殿高与净宽安全适配缩放，加载完毕后无缝隐藏程序化占位神像）。
 * 严防静态合批与空组裁剪吞噬：
 *   - socket 标记 keepEmpty + noConsolidate，避免 consolidate() / consolidateGroupByMaterial() 删除空挂点；
 *   - fallbackGroup 全子树标记 noConsolidate + keepEmpty，确保占位程序化神像绝不被烘烤进合批块；
 *   - 异步挂载完毕后先确保 matrixWorldAutoUpdate = true 计算完整世界矩阵，再冻结静态矩阵并卸载占位组！
 */
const _pendingStatueMounts = [];
let _statueFlushScheduled = false;
function scheduleStatueMountTask(fn) {
  _pendingStatueMounts.push(fn);
  if (_statueFlushScheduled) return;
  _statueFlushScheduled = true;
  const drain = () => {
    const batch = _pendingStatueMounts.splice(0, 4);
    for (let i = 0; i < batch.length; i++) {
      try { batch[i](); } catch { /* ignore */ }
    }
    if (_pendingStatueMounts.length > 0) {
      setTimeout(drain, 0);
    } else {
      _statueFlushScheduled = false;
    }
  };
  setTimeout(drain, 0);
}

export function mountSongSculptedStatue(parent, {
  key,
  pos = [0, 0, 0],
  rotY = 0,
  targetHeight = 3.2,
  maxWidth = null,
  maxDepth = null,
  fallbackGroup = null,
  castShadow = false,
  frustumCulled = true,
} = {}) {
  if (typeof window === 'undefined' || !SONG_STATUE_MANIFEST[key]) return null;
  mountStats.requested++;

  if (fallbackGroup) {
    fallbackGroup.userData.noConsolidate = true;
    fallbackGroup.userData.keepEmpty = true;
    fallbackGroup.traverse(o => {
      o.userData.noConsolidate = true;
      o.userData.keepEmpty = true;
    });
  }

  const socket = new THREE.Group();
  socket.name = `song-statue-glb-${key}`;
  socket.userData.keepEmpty = true;
  socket.userData.noConsolidate = true;
  socket.position.set(pos[0], pos[1], pos[2]);
  if (rotY) socket.rotation.y = rotY;
  socket.updateMatrix();
  parent.add(socket);

  loadSongStatueAsset(key).then(asset => {
    scheduleStatueMountTask(() => {
      if (!asset) {
        mountStats.failed++;
        return;
      }
      let sc = targetHeight;
      if (maxWidth && asset.dims.x > 0.05) {
        sc = Math.min(sc, maxWidth / asset.dims.x);
      }
      if (maxDepth && asset.dims.z > 0.05) {
        sc = Math.min(sc, maxDepth / asset.dims.z);
      }
      const near = asset.template.clone(true);
      near.scale.setScalar(sc);
      // 关键修复：先保持 matrixAutoUpdate / matrixWorldAutoUpdate 为 true 算出完整世界矩阵，再冻结以防全部神像留在原点 (0,0,0)！
      socket.matrixAutoUpdate = true;
      socket.matrixWorldAutoUpdate = true;
      socket.updateWorldMatrix(true,false);
      const height=sc*socket.matrixWorld.getMaxScaleOnAxis();
      const inst=sculptureLevels(near,asset.lower,height);
      if(inst.isLOD)mountStats.transitions++;
      inst.traverse(o => {
        o.matrixAutoUpdate = true;
        o.matrixWorldAutoUpdate = true;
        if (!o.isMesh) return;
        if (castShadow) o.castShadow = true;
        if (!frustumCulled) o.frustumCulled = false;
      });
      socket.updateMatrix();
      inst.updateMatrix();
      socket.add(inst);
      socket.updateWorldMatrix(true, true);

      socket.matrixAutoUpdate = false;
      socket.matrixWorldAutoUpdate = false;
      inst.traverse(o => {
        o.matrixAutoUpdate = false;
        o.matrixWorldAutoUpdate = false;
      });

      if (height <= 12 && !SONG_STATUE_MANIFEST[key].limestone) {
        socket.getWorldPosition(_tmpStatuePos);
        // These small sculptures are indoors. Keep a generous margin through
        // open doorways, without drawing whole interior groups from the river.
        const maxDist = Math.min(340, Math.max(118, height * 34));
        const entry = { socket, wx: _tmpStatuePos.x, wz: _tmpStatuePos.z, maxDistSq: maxDist * maxDist };
        _culledStatues.push(entry);
        if (Number.isFinite(_lastStatueVx)) {
          const dx = entry.wx - _lastStatueVx;
          const dz = entry.wz - _lastStatueVz;
          socket.visible = (dx * dx + dz * dz) <= entry.maxDistSq;
        }
      }

      if (fallbackGroup) {
        fallbackGroup.visible = false;
        fallbackGroup.parent?.remove(fallbackGroup);
        fallbackGroup.traverse(o => { if (o.isMesh) o.geometry?.dispose?.(); });
      }
      mountStats.mounted++;
      mountStats.byKey[key] = (mountStats.byKey[key] || 0) + 1;
    });
  });

  return socket;
}
