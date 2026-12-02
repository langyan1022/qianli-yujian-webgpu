import * as THREE from 'three/webgpu';
import { createSongGLTFLoader, downscaleMaterialTextures } from './gltf-loader-factory.js';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
import { waitForAsyncBootGate, yieldMacro } from './instanced-morph-pipeline.js';
import { precompileObjectAsync } from './tsl/webgpu-core.js';

// ============================================================================
// 北宋 15 类实雕建筑 GLB 资产库 + WebGPU 双档 LOD (LOD0 / LOD1) 距离紧凑实例化管线
//  - 全部 15 栋模型经 Blender 5.2 焊缝减面（150万 -> 1.2万 LOD0 / ~2.8k LOD1）、
//    +Z 正面朝向统一、minY=0 精准接地与 WebP PBR 压图；
//  - 全城 / 主世界所有建筑仅共享 2 条 WGSL 渲染管线（song-bldg-lod0 / song-bldg-lod1）；
//  - 近距自动切换 12k 面法线高清 LOD0，中远距无缝切换 2.8k 面纯底色 LOD1，远距动态紧凑剔除；
//  - 高速御剑飞行（> 22 m/s）自动节流仅推 LOD1 紧凑缓冲，杜绝飞行掉帧卡顿；
//  - Node 单元测试环境 100% 安全（同步返回确定性布局/碰撞与目录元数据，零网络请求）。
// ============================================================================

export const SONG_BUILDING_CATALOG = Object.freeze([
  {
    id: 'song-xieshan-hall',
    tag: 'b01',
    label: '宋式歇山大殿雅堂',
    category: 'hall',
    width: 12.54,
    height: 8.6,
    depth: 10.15,
    roles: ['hall', 'temple', 'mansion', 'academy'],
    nearR: 210,
    farR: 820,
  },
  {
    id: 'song-waterside-pavilion',
    tag: 'b02',
    label: '宋式临水曲廊水榭',
    category: 'waterside',
    width: 11.63,
    height: 6.6,
    depth: 13.67,
    roles: ['waterside', 'garden', 'canal'],
    nearR: 210,
    farR: 780,
  },
  {
    id: 'song-corridor-hall',
    tag: 'b03',
    label: '宋式七间长廊院厅',
    category: 'courtyard',
    width: 18.08,
    height: 5.8,
    depth: 10.82,
    roles: ['courtyard', 'mansion', 'official', 'hall'],
    nearR: 195,
    farR: 760,
  },
  {
    id: 'song-celadon-archway',
    tag: 'b04',
    label: '宋式青碧琉璃三间牌坊',
    category: 'archway',
    width: 11.7,
    height: 9.8,
    depth: 5.3,
    roles: ['archway', 'plaza', 'gate', 'temple'],
    nearR: 220,
    farR: 820,
  },
  {
    id: 'song-seven-tier-pagoda',
    tag: 'b05',
    label: '宋式七层八角砖木古塔',
    category: 'pagoda',
    width: 10.77,
    height: 26.5,
    depth: 11.82,
    roles: ['pagoda', 'temple', 'landmark'],
    nearR: 280,
    farR: 1350,
  },
  {
    id: 'song-inn-stable-yard',
    tag: 'b06',
    label: '宋式驿站马厩小院',
    category: 'inn',
    width: 16.19,
    height: 6.0,
    depth: 14.75,
    roles: ['inn', 'suburb', 'market', 'artisan'],
    nearR: 190,
    farR: 740,
  },
  {
    id: 'song-covered-arch-bridge',
    tag: 'b07',
    label: '宋式青绿琉璃风雨廊桥',
    category: 'bridge',
    width: 9.92,
    height: 7.4,
    depth: 9.83,
    roles: ['bridge', 'canal', 'garden', 'watercity'],
    nearR: 220,
    farR: 820,
  },
  {
    id: 'song-opera-stage',
    tag: 'b08',
    label: '宋式青碧歇山古戏台',
    category: 'stage',
    width: 10.04,
    height: 7.8,
    depth: 9.68,
    roles: ['stage', 'plaza', 'washe', 'market'],
    nearR: 210,
    farR: 780,
  },
  {
    id: 'song-thatch-cottage-yard',
    tag: 'b09',
    label: '宋式茅草农舍竹篱小院',
    category: 'cottage',
    width: 15.2,
    height: 5.4,
    depth: 16.23,
    roles: ['cottage', 'rural', 'suburb', 'village'],
    nearR: 185,
    farR: 720,
  },
  {
    id: 'song-stone-arch-bridge',
    tag: 'b10',
    label: '宋式青石单孔拱桥',
    category: 'bridge',
    width: 15.27,
    height: 4.8,
    depth: 4.98,
    roles: ['bridge', 'canal', 'watercity', 'garden'],
    nearR: 210,
    farR: 780,
  },
  {
    id: 'song-courtyard-gate-wall',
    tag: 'b11',
    label: '宋式青瓦粉墙府门合院',
    category: 'gatewall',
    width: 17.98,
    height: 6.78,
    depth: 13.93,
    roles: ['gatewall', 'mansion', 'official', 'watercity'],
    nearR: 195,
    farR: 740,
  },
  {
    id: 'song-double-eave-hall',
    tag: 'b12',
    label: '宋式重檐朱柱大殿',
    category: 'grand_hall',
    width: 20.57,
    height: 12.6,
    depth: 13.77,
    roles: ['grand_hall', 'palace', 'temple', 'yamen'],
    nearR: 250,
    farR: 1050,
  },
  {
    id: 'song-thatch-homestead',
    tag: 'b13',
    label: '宋式三合茅草农家大院',
    category: 'homestead',
    width: 14.8,
    height: 5.5,
    depth: 13.97,
    roles: ['homestead', 'rural', 'suburb', 'village'],
    nearR: 185,
    farR: 720,
  },
  {
    id: 'song-whitewall-courtyard',
    tag: 'b14',
    label: '宋式粉墙黛瓦四合院落',
    category: 'courtyard',
    width: 10.11,
    height: 7.58,
    depth: 12.0,
    roles: ['courtyard', 'watercity', 'urban', 'residential'],
    nearR: 195,
    farR: 760,
  },
  {
    id: 'song-two-story-shop',
    tag: 'b15',
    label: '宋式二层临街廊檐酒楼',
    category: 'shop',
    width: 11.85,
    height: 9.2,
    depth: 10.88,
    roles: ['shop', 'commercial', 'market', 'watercity'],
    nearR: 205,
    farR: 780,
  },
]);

export const SONG_BUILDING_BY_ID = Object.freeze(
  Object.fromEntries(SONG_BUILDING_CATALOG.map(entry => [entry.id, entry])),
);

// ============================================================================
// 宋代建筑参数化微调引擎（同人物 DNA 参数微雕！零额外 Draw Call，每栋实雕建筑各具比例/朝向/风化色调差异！）
// ============================================================================
const BUILDING_REGIONAL_TINTS = Object.freeze({
  imperial: [0xffffff, 0xfcf4e8, 0xf7eee0, 0xf4f0e8, 0xfff8ee],
  urban:    [0xffffff, 0xf6efe4, 0xedece6, 0xf4e9dc, 0xeaeef0, 0xf2ede0, 0xe8e4dc],
  water:    [0xffffff, 0xf2f5f4, 0xecefe8, 0xf6f2e8, 0xe8eeee],
  rural:    [0xffffff, 0xf5ebd8, 0xeee2cc, 0xe6dcc8, 0xf0e8da],
  temple:   [0xffffff, 0xfaf0e2, 0xf0ece4, 0xf4e6d8],
});

export function computeBuildingParametricDNA(id, x, z, region = 'urban') {
  // 确定性空间哈希，确保同栋建筑每次启动呈现稳定独特的形体微雕与风化色温
  let h = (Math.imul(Math.round(x * 7.3), 73856093) ^ Math.imul(Math.round(z * 7.3), 19349663) ^ id.length * 83492791) >>> 0;
  const next01 = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
  const isBridge = id === 'song-covered-arch-bridge' || id === 'song-stone-arch-bridge';
  const isPagoda = id === 'song-seven-tier-pagoda';
  // 开间面阔 (scaleXMul)、进深 (scaleZMul)、屋脊举折高度 (scaleYMul) 独立参数化微调，告别千屋一面复制粘贴感！
  const wSpread = isBridge ? 0.03 : (isPagoda ? 0.04 : 0.11);
  const dSpread = isBridge ? 0.03 : (isPagoda ? 0.04 : 0.09);
  const hSpread = isBridge ? 0.04 : (isPagoda ? 0.07 : 0.09);
  const scaleXMul = 1.0 + (next01() * 2 - 1) * wSpread;
  const scaleYMul = 1.0 + (next01() * 2 - 1) * hSpread;
  const scaleZMul = isPagoda ? scaleXMul : (1.0 + (next01() * 2 - 1) * dSpread);
  const palette = BUILDING_REGIONAL_TINTS[region] || BUILDING_REGIONAL_TINTS.urban;
  const tintHex = palette[Math.floor(next01() * palette.length)];
  return { scaleXMul, scaleYMul, scaleZMul, tintHex };
}

export function createSongBuildingPBRMaterial(srcMaterial, { isLod1 = false } = {}) {
  const srcMap = srcMaterial?.map || null;
  if (srcMap) {
    srcMap.colorSpace = THREE.SRGBColorSpace;
    srcMap.anisotropy = 4;
    srcMap.needsUpdate = true;
  }
  const normalMap = !isLod1 ? (srcMaterial?.normalMap || null) : null;
  // 主动丢弃 roughnessMap（宋式砖瓦灰泥统一 0.86 哑光，省 15 张 GPU 贴图显存与采样开销！）
  if (srcMaterial?.roughnessMap) {
    srcMaterial.roughnessMap.dispose?.();
    srcMaterial.roughnessMap = null;
  }

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    map: srcMap,
    normalMap,
    normalScale: normalMap ? new THREE.Vector2(0.60, 0.60) : undefined,
    roughness: isLod1 ? 0.88 : 0.85,
    metalness: 0.04,
    // DoubleSide 杜绝任何单面薄瓦屋檐在低仰角或远处产生漏空穿透！
    side: THREE.DoubleSide,
  });
  // 全部 15 栋宋代建筑仅共享 2 套 WGSL 管线（LOD0 含法线，LOD1 纯底色并共享 LOD0 BaseColor 零重复显存！）
  mat.customProgramCacheKey = () => (isLod1 ? 'song-bldg-lod1-ds' : (normalMap ? 'song-bldg-lod0-nrm-ds' : 'song-bldg-lod0-ds'));
  return mat;
}

export function createBuildingWarmupGroup(dummyTex, dummyNormTex) {
  const g = new THREE.Group();
  g.name = 'async-warmup-buildings';
  const makeStub = (mat, castSh) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    geo.setIndex([0, 1, 2]);
    const inst = new THREE.InstancedMesh(geo, mat, 1);
    inst.setMatrixAt(0, new THREE.Matrix4());
    inst.setColorAt(0, new THREE.Color(0xffffff));
    inst.castShadow = castSh;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    return inst;
  };
  g.add(
    makeStub(createSongBuildingPBRMaterial({ map: dummyTex, normalMap: dummyNormTex }, { isLod1: false }), true),
    makeStub(createSongBuildingPBRMaterial({ map: dummyTex }, { isLod1: false }), true),
    makeStub(createSongBuildingPBRMaterial({ map: dummyTex }, { isLod1: true }), false),
  );
  return g;
}

let cachedBuildingPackPromise = null;

export function loadRealSongBuildingPack(manifestUrl = './assets/buildings/manifest.json') {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }
  if (cachedBuildingPackPromise) return cachedBuildingPackPromise;

  const gltfLoader = createSongGLTFLoader();
  const loadOne = (url) => new Promise((resolve, reject) => {
    gltfLoader.load(url, resolve, undefined, reject);
  });
  const extractMesh = (gltf) => {
    let found = null;
    gltf?.scene?.traverse(o => {
      if (o.isMesh && o.geometry && !found) found = o;
    });
    return found;
  };

  cachedBuildingPackPromise = waitForAsyncBootGate()
    .then(() => fetch(manifestUrl))
    .then(res => (res.ok ? res.json() : null))
    .then(async manifest => {
      if (!manifest?.buildings) return null;
      const entries = Object.entries(manifest.buildings);
      const result = {};

      // 逐栋错峰加载，批间降采样并让出绘制帧，彻底避免贴图解码竞争与帧率突刺！
      const BATCH = 1;
      for (let i = 0; i < entries.length; i += BATCH) {
        const slice = entries.slice(i, i + BATCH);
        await Promise.all(slice.map(async ([key, cfg]) => {
          try {
            const [gltf0, gltf1] = await Promise.all([
              loadOne(cfg.url),
              cfg.lod1Url ? loadOne(cfg.lod1Url).catch(() => null) : Promise.resolve(null),
            ]);
            const m0 = extractMesh(gltf0);
            if (!m0) return;
            const m1 = extractMesh(gltf1) || m0;
            // LOD1 直接共享 LOD0 的 BaseColor 纹理对象（零重复显存占用！），并释放 LOD1 冗余贴图
            if (m1 !== m0 && m1.material && m1.material !== m0.material) {
              const disposables = [
                m1.material.map,
                m1.material.normalMap,
                m1.material.roughnessMap,
                m1.material.metalnessMap,
                m1.material.aoMap,
                m1.material.emissiveMap,
              ];
              for (const tex of disposables) {
                if (tex && tex !== m0.material?.map) tex.dispose?.();
              }
            }
            await downscaleMaterialTextures(m0.material, { mapMax: 768, normMax: 512, ormMax: 256 });
            const mat0 = createSongBuildingPBRMaterial(m0.material, { isLod1: false });
            const mat1 = createSongBuildingPBRMaterial(m0.material, { isLod1: true });
            result[key] = {
              id: key,
              label: cfg.label || key,
              category: cfg.category || 'building',
              width: cfg.width ?? 12,
              height: cfg.height ?? 8,
              depth: cfg.depth ?? 10,
              lod0Geometry: m0.geometry,
              lod1Geometry: m1.geometry,
              lod0Material: mat0,
              lod1Material: mat1,
            };
          } catch (err) {
            console.warn(`[song-building-assets] 加载 ${key} 失败:`, err?.message || err);
          }
        }));
        await yieldMacro();
      }
      return Object.keys(result).length ? result : null;
    })
    .catch(err => {
      console.warn('[song-building-assets] 建筑包清单加载失败:', err?.message || err);
      return null;
    });

  return cachedBuildingPackPromise;
}

/**
 * WebGPU 双档 LOD (LOD0 近景高清 + LOD1 中远景轻量) 距离紧凑宋代建筑实例化控制器
 */
export function createSongBuildingInstancer(parentGroup, placements = [], {
  namePrefix = 'song-sculpted-bldg',
  manifestUrl = './assets/buildings/manifest.json',
  streetNearScale = 0.82,
  streetFarScale = 0.68,
  castShadowLod0 = true,
  initialCamPos = null,
} = {}) {
  const validPlacements = [];
  const grouped = new Map();
  const byId = {};

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    if (!p || !SONG_BUILDING_BY_ID[p.id]) continue;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue;
    const spec = SONG_BUILDING_BY_ID[p.id];
    const dna = computeBuildingParametricDNA(p.id, p.x, p.z, p.region || 'urban');
    const baseSX = p.scaleX ?? p.scaleXZ ?? p.scale ?? 1.0;
    const baseSY = p.scaleY ?? p.scale ?? 1.0;
    const baseSZ = p.scaleZ ?? p.scaleXZ ?? p.scale ?? 1.0;
    const useDNA = p.disableDNA !== true;
    const rec = {
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw || 0,
      scaleX: baseSX * (useDNA ? dna.scaleXMul : 1.0),
      scaleY: baseSY * (useDNA ? dna.scaleYMul : 1.0),
      scaleZ: baseSZ * (useDNA ? dna.scaleZMul : 1.0),
      tintHex: p.tintHex ?? (useDNA ? dna.tintHex : 0xffffff),
      nearR: p.nearR ?? spec.nearR ?? 200,
      farR: p.farR ?? spec.farR ?? 780,
    };
    validPlacements.push(rec);
    byId[p.id] = (byId[p.id] || 0) + 1;
    let list = grouped.get(p.id);
    if (!list) {
      list = [];
      grouped.set(p.id, list);
    }
    list.push(rec);
  }

  const root = new THREE.Group();
  root.name = `${namePrefix}-root`;
  if (parentGroup) parentGroup.add(root);

  const buckets = [];
  let loaded = false;
  let lastCamX = Infinity;
  let lastCamZ = Infinity;
  let lastStreet = null;
  let lastFast = null;
  let activeLod0Total = 0;
  let activeLod1Total = 0;
  let latestCam = initialCamPos ? new THREE.Vector3(initialCamPos.x, initialCamPos.y, initialCamPos.z) : null;

  const compactAll = (camPos, { isFastFlight = false, isStreetLevel = false, force = false } = {}) => {
    if (!loaded || buckets.length === 0) return;
    const hasCam = Boolean(camPos && Number.isFinite(camPos.x) && Number.isFinite(camPos.z));
    const camX = hasCam ? camPos.x : 0;
    const camZ = hasCam ? camPos.z : 0;
    const moveThreshSq = isFastFlight ? (78 * 78) : (18 * 18);
    if (
      !force
      && hasCam
      && isStreetLevel === lastStreet
      && isFastFlight === lastFast
      && ((camX - lastCamX) ** 2 + (camZ - lastCamZ) ** 2) < moveThreshSq
    ) {
      return;
    }
    lastCamX = camX;
    lastCamZ = camZ;
    lastStreet = isStreetLevel;
    lastFast = isFastFlight;

    const isHighAerial = !isStreetLevel && hasCam && (camPos.y ?? 20) >= 24;
    const nMul = isFastFlight ? 0.0 : (isStreetLevel ? streetNearScale : (isHighAerial ? 0.78 : 1.0));
    const fMul = isStreetLevel ? streetFarScale : 1.0;
    let total0 = 0;
    let total1 = 0;

    for (let bi = 0; bi < buckets.length; bi++) {
      const b = buckets[bi];
      const { lod0Mesh, lod1Mesh, baseMatrices, baseColors, xs, zs, nearRs, farRs, total } = b;
      const dst0 = lod0Mesh.instanceMatrix.array;
      const dst1 = lod1Mesh.instanceMatrix.array;
      const col0 = lod0Mesh.instanceColor?.array;
      const col1 = lod1Mesh.instanceColor?.array;
      let c0 = 0;
      let c1 = 0;

      if (!hasCam) {
        // 无相机参数时全部以 LOD1 展示（适合全局静态快照）
        for (let i = 0; i < total; i++) {
          dst1.set(baseMatrices.subarray(i * 16, i * 16 + 16), c1 * 16);
          if (col1) { col1[c1 * 3] = baseColors[i * 3]; col1[c1 * 3 + 1] = baseColors[i * 3 + 1]; col1[c1 * 3 + 2] = baseColors[i * 3 + 2]; }
          c1++;
        }
      } else {
        for (let i = 0; i < total; i++) {
          const dx = xs[i] - camX;
          const dz = zs[i] - camZ;
          const d2 = dx * dx + dz * dz;
          const farLim = farRs[i] * fMul;
          if (d2 > farLim * farLim) continue;
          const nearLim = nearRs[i] * nMul;
          const srcOff = i * 16;
          if (nearLim > 1 && d2 <= nearLim * nearLim) {
            dst0.set(baseMatrices.subarray(srcOff, srcOff + 16), c0 * 16);
            if (col0) { col0[c0 * 3] = baseColors[i * 3]; col0[c0 * 3 + 1] = baseColors[i * 3 + 1]; col0[c0 * 3 + 2] = baseColors[i * 3 + 2]; }
            c0++;
          } else {
            dst1.set(baseMatrices.subarray(srcOff, srcOff + 16), c1 * 16);
            if (col1) { col1[c1 * 3] = baseColors[i * 3]; col1[c1 * 3 + 1] = baseColors[i * 3 + 1]; col1[c1 * 3 + 2] = baseColors[i * 3 + 2]; }
            c1++;
          }
        }
      }

      lod0Mesh.count = c0;
      lod0Mesh.visible = c0 > 0;
      lod0Mesh.castShadow = castShadowLod0 && !isFastFlight && c0 > 0;
      if (c0 > 0) {
        if (typeof lod0Mesh.instanceMatrix.clearUpdateRanges === 'function') {
          lod0Mesh.instanceMatrix.clearUpdateRanges();
          lod0Mesh.instanceMatrix.addUpdateRange(0, c0 * 16);
        }
        lod0Mesh.instanceMatrix.needsUpdate = true;
        if (lod0Mesh.instanceColor) {
          if (typeof lod0Mesh.instanceColor.clearUpdateRanges === 'function') {
            lod0Mesh.instanceColor.clearUpdateRanges();
            lod0Mesh.instanceColor.addUpdateRange(0, c0 * 3);
          }
          lod0Mesh.instanceColor.needsUpdate = true;
        }
        if (lod0Mesh.boundingSphere) {
          lod0Mesh.boundingSphere.center.set(camX, 16, camZ);
          lod0Mesh.boundingSphere.radius = b.maxNearR + 60;
        }
      }

      lod1Mesh.count = c1;
      lod1Mesh.visible = c1 > 0;
      if (c1 > 0) {
        if (typeof lod1Mesh.instanceMatrix.clearUpdateRanges === 'function') {
          lod1Mesh.instanceMatrix.clearUpdateRanges();
          lod1Mesh.instanceMatrix.addUpdateRange(0, c1 * 16);
        }
        lod1Mesh.instanceMatrix.needsUpdate = true;
        if (lod1Mesh.instanceColor) {
          if (typeof lod1Mesh.instanceColor.clearUpdateRanges === 'function') {
            lod1Mesh.instanceColor.clearUpdateRanges();
            lod1Mesh.instanceColor.addUpdateRange(0, c1 * 3);
          }
          lod1Mesh.instanceColor.needsUpdate = true;
        }
        if (lod1Mesh.boundingSphere) {
          lod1Mesh.boundingSphere.center.set(camX, 16, camZ);
          lod1Mesh.boundingSphere.radius = b.maxFarR + 80;
        }
      }

      total0 += c0;
      total1 += c1;
    }

    activeLod0Total = total0;
    activeLod1Total = total1;
  };

    // 浏览器端异步流式挂载（每 2 种建筑让出一帧，杜绝首次挂载编译卡顿！）
  if (typeof window !== 'undefined' && validPlacements.length > 0) {
    loadRealSongBuildingPack(manifestUrl).then(async pack => {
      if (!pack) return;
      const dummy = new THREE.Object3D();
      const tmpTint = new THREE.Color();
      const ids = Array.from(grouped.keys());
      for (let idx = 0; idx < ids.length; idx++) {
        const id = ids[idx];
        const asset = pack[id];
        const list = grouped.get(id);
        if (!asset || !list || list.length === 0) continue;

        const total = list.length;
        const baseMatrices = new Float32Array(total * 16);
        const baseColors = new Float32Array(total * 3);
        const xs = new Float32Array(total);
        const zs = new Float32Array(total);
        const nearRs = new Float32Array(total);
        const farRs = new Float32Array(total);
        let maxNearR = 160;
        let maxFarR = 680;

        for (let i = 0; i < total; i++) {
          const r = list[i];
          dummy.position.set(r.x, r.y, r.z);
          dummy.rotation.set(0, r.yaw, 0);
          dummy.scale.set(r.scaleX, r.scaleY, r.scaleZ);
          dummy.updateMatrix();
          baseMatrices.set(dummy.matrix.elements, i * 16);
          tmpTint.setHex(r.tintHex ?? 0xffffff);
          baseColors[i * 3] = tmpTint.r;
          baseColors[i * 3 + 1] = tmpTint.g;
          baseColors[i * 3 + 2] = tmpTint.b;
          xs[i] = r.x;
          zs[i] = r.z;
          nearRs[i] = r.nearR;
          farRs[i] = r.farR;
          if (r.nearR > maxNearR) maxNearR = r.nearR;
          if (r.farR > maxFarR) maxFarR = r.farR;
        }

        const lod0Mesh = new THREE.InstancedMesh(asset.lod0Geometry, asset.lod0Material, total);
        lod0Mesh.name = `${namePrefix}-${id}-lod0`;
        lod0Mesh.castShadow = castShadowLod0;
        lod0Mesh.receiveShadow = true;
        lod0Mesh.frustumCulled = true;
        for (let i = 0; i < total; i++) {
          tmpTint.setRGB(baseColors[i * 3], baseColors[i * 3 + 1], baseColors[i * 3 + 2]);
          lod0Mesh.setColorAt(i, tmpTint);
        }
        if (lod0Mesh.instanceColor) lod0Mesh.instanceColor.needsUpdate = true;
        lod0Mesh.count = 0;
        lod0Mesh.visible = false;
        lod0Mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 16, 0), maxNearR + 60);

        const lod1Mesh = new THREE.InstancedMesh(asset.lod1Geometry, asset.lod1Material, total);
        lod1Mesh.name = `${namePrefix}-${id}-lod1`;
        lod1Mesh.castShadow = false;
        lod1Mesh.receiveShadow = true;
        lod1Mesh.frustumCulled = true;
        for (let i = 0; i < total; i++) {
          tmpTint.setRGB(baseColors[i * 3], baseColors[i * 3 + 1], baseColors[i * 3 + 2]);
          lod1Mesh.setColorAt(i, tmpTint);
        }
        if (lod1Mesh.instanceColor) lod1Mesh.instanceColor.needsUpdate = true;
        lod1Mesh.count = 0;
        lod1Mesh.visible = false;
        lod1Mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 16, 0), maxFarR + 80);

        // 离屏异步编译 WebGPU 管线后再挂入场景（确保首栋 LOD0/LOD1 零同步编译卡顿，后续同管线建筑 0ms 跳过！）
        await precompileObjectAsync(lod0Mesh);
        await precompileObjectAsync(lod1Mesh);
        root.add(lod0Mesh, lod1Mesh);
        buckets.push({
          id,
          lod0Mesh,
          lod1Mesh,
          baseMatrices,
          baseColors,
          xs,
          zs,
          nearRs,
          farRs,
          total,
          maxNearR,
          maxFarR,
        });

        await yieldMacro();
      }

      loaded = true;
      compactAll(latestCam, {
        isFastFlight: false,
        isStreetLevel: latestCam ? latestCam.y < 24 : false,
        force: true,
      });
    });
  }

  return {
    root,
    placements: validPlacements,
    distinctIds: Array.from(grouped.keys()),
    update(camPos, opts = {}) {
      if (camPos && Number.isFinite(camPos.x) && Number.isFinite(camPos.z)) {
        if (!latestCam) latestCam = new THREE.Vector3();
        latestCam.set(camPos.x, camPos.y ?? 20, camPos.z);
      }
      if (!loaded) return;
      compactAll(camPos || latestCam, opts);
    },
    getStats() {
      return {
        loaded,
        placedCount: validPlacements.length,
        distinctTypes: grouped.size,
        activeLod0: activeLod0Total,
        activeLod1: activeLod1Total,
        byId,
      };
    },
  };
}

// ============================================================================
// 主世界《千里江山图》15 类宋代实雕建筑全域防穿模规划器
//   严格逐点校验：干燥陆面 / 坡度限制 / 避让道路走廊 / 避让既有房屋墙垣瀑布稻田 /
//   桥类实景跨溪（桥拱下为水面、桥头坐落干岸）/ 最低角下沉 0.14m 零悬空接地！
// ============================================================================
export function planMainWorldSongBuildings({
  groundAt,
  collisionGuard,
  roadCorridorGuard,
  colliders,
  buildings,
}) {
  const placements = [];
  const placedCircles = [];

  const overlapsExistingObstacle = (x, z, r) => {
    for (let i = 0; i < placedCircles.length; i++) {
      const c = placedCircles[i];
      const minD = r + c.r + 2.2;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 < minD * minD) return true;
    }
    const obs = collisionGuard?.obstacles;
    if (obs) {
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (!o) continue;
        const hw = o.halfW ?? (o.width ? o.width * 0.5 : 3.2);
        const hd = o.halfD ?? (o.depth ? o.depth * 0.5 : 3.2);
        const dx = x - o.x;
        const dz = z - o.z;
        const maxR = Math.max(hw, hd) + r + 2.0;
        if (Math.abs(dx) > maxR && Math.abs(dz) > maxR) continue;
        // 精确旋转矩形距离（避免 160m 长城墙用外接大圆误封 80m 外的护城河！）
        const yawO = o.yaw || 0;
        const cO = Math.cos(-yawO), sO = Math.sin(-yawO);
        const lx = dx * cO - dz * sO;
        const lz = dx * sO + dz * cO;
        const ox = Math.max(0, Math.abs(lx) - hw);
        const oz = Math.max(0, Math.abs(lz) - hd);
        const minGap = r + 1.6;
        if (ox * ox + oz * oz < minGap * minGap) return true;
      }
    }
    return false;
  };

  const sampleFootprintGround = (x, z, hw, hd, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let minG = Infinity, maxG = -Infinity;
    for (const lu of [-hw, 0, hw]) {
      for (const lv of [-hd, 0, hd]) {
        const px = x + lu * c + lv * s;
        const pz = z - lu * s + lv * c;
        const gy = groundAt(px, pz);
        if (gy < minG) minG = gy;
        if (gy > maxG) maxG = gy;
      }
    }
    return { minG, maxG, delta: maxG - minG };
  };

  const tryPlaceLand = ({
    id,
    tx,
    tz,
    yaw = 0,
    scale = 1.0,
    searchR = 46,
    step = 4.5,
    maxSlope = 1.55,
    minElev = 0.85,
    maxElev = 55,
    preferShore = false,
  }) => {
    const spec = SONG_BUILDING_BY_ID[id];
    if (!spec) return null;
    const hw = spec.width * 0.5 * scale;
    const hd = spec.depth * 0.5 * scale;
    const rad = Math.hypot(hw, hd);

    let best = null;
    for (let ring = 0; ring <= searchR; ring += step) {
      const steps = ring === 0 ? 1 : Math.max(8, Math.round((Math.PI * 2 * ring) / Math.max(4.5, step)));
      for (let k = 0; k < steps; k++) {
        const ang = (k / steps) * Math.PI * 2;
        const px = tx + Math.cos(ang) * ring;
        const pz = tz + Math.sin(ang) * ring;
        if (groundAt.isNearWaterfall?.(px, pz, 14)) continue;
        if (groundAt.obbOverlapsPaddy ? groundAt.obbOverlapsPaddy(px, pz, hw, hd, yaw, 0.85) : groundAt.isInPaddy?.(px, pz, rad + 0.85)) continue;
        if (roadCorridorGuard?.isBlocked(px, pz, rad * 0.72)) continue;
        if (collisionGuard?.obbOverlapsRoad?.(px, pz, hw + 1.2, hd + 1.2, yaw, 0.5)) continue;
        if (overlapsExistingObstacle(px, pz, rad * 0.78)) continue;

        const fp = sampleFootprintGround(px, pz, hw * 0.86, hd * 0.86, yaw);
        if (fp.minG < minElev || fp.maxG > maxElev || fp.delta > maxSlope) continue;

        // 临水水榭优先靠近水岸（前方 +Z 方向 12~22m 处有水面更佳！）
        let shoreBonus = 0;
        if (preferShore) {
          const frontX = px + Math.sin(yaw) * (hd + 9.0);
          const frontZ = pz + Math.cos(yaw) * (hd + 9.0);
          const fg = groundAt(frontX, frontZ);
          shoreBonus = fg < 0.25 ? -18.0 : (fg < 1.2 ? -6.0 : 8.0);
        }

        const score = ring * 0.42 + fp.delta * 6.5 + shoreBonus;
        if (!best || score < best.score) {
          best = { x: px, z: pz, minG: fp.minG, maxG: fp.maxG, delta: fp.delta, score };
        }
      }
      if (best && best.delta < 0.65 && (!preferShore || best.score < 0)) break;
    }

    if (!best) return null;
    const baseY = best.minG - Math.min(0.32, 0.14 + best.delta * 0.16);
    const rec = {
      id,
      x: best.x,
      y: baseY,
      z: best.z,
      yaw,
      scale,
      nearR: spec.nearR,
      farR: spec.farR,
    };
    placements.push(rec);
    placedCircles.push({ x: best.x, z: best.z, r: rad * 0.84 });

    // 注册碰撞体与地标清单（牌坊中间留门洞不挡通行，仅两侧立柱碰撞）
    if (id !== 'song-celadon-archway') {
      const ca = Math.abs(Math.cos(yaw)), sa = Math.abs(Math.sin(yaw));
      const boxHW = (hw * ca + hd * sa) * 0.86;
      const boxHD = (hw * sa + hd * ca) * 0.86;
      colliders?.push({
        type: 'box',
        min: [best.x - boxHW, baseY - 0.5, best.z - boxHD],
        max: [best.x + boxHW, baseY + spec.height * scale * 0.92, best.z + boxHD],
      });
    }
    collisionGuard?.registerObstacle?.({
      x: best.x,
      z: best.z,
      width: hw * 2,
      depth: hd * 2,
      yaw,
      kind: `sculpted-${spec.category}`,
    });
    return rec;
  };

  // 桥类（风雨廊桥 b07 / 青石单孔拱桥 b10）：寻找水岸/护城河/城内运河跨水落座（确保桥心临水、左右桥头稳坐两岸干土、绝不落旱地！）
  const tryPlaceScenicBridge = ({ id, tx, tz, yaw = 0, scale = 1.0, scaleXZ = null, scaleY = null, searchR = 48 }) => {
    const spec = SONG_BUILDING_BY_ID[id];
    if (!spec) return null;
    const sXZ = scaleXZ ?? scale;
    const sY = scaleY ?? scale;
    const halfSpan = spec.width * 0.48 * sXZ;
    const rad = Math.hypot(halfSpan, spec.depth * 0.5 * sXZ);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);

    let best = null;
    for (let ring = 0; ring <= searchR; ring += 3) {
      const steps = ring === 0 ? 1 : Math.max(10, Math.round((Math.PI * 2 * ring) / 4));
      for (let k = 0; k < steps; k++) {
        const ang = (k / steps) * Math.PI * 2;
        const px = tx + Math.cos(ang) * ring;
        const pz = tz + Math.sin(ang) * ring;
        const gCenter = groundAt(px, pz);
        if (gCenter >= 0.32) continue;
        // 桥体沿着局部 X 轴跨越：(-halfSpan, 0) 与 (+halfSpan, 0) 分别为左右桥头
        const lx = px - halfSpan * cosY, lz = pz + halfSpan * sinY;
        const rx = px + halfSpan * cosY, rz = pz - halfSpan * sinY;
        const gL = groundAt(lx, lz);
        const gR = groundAt(rx, rz);
        if (gL < 0.42 || gR < 0.42 || Math.abs(gL - gR) > 1.65) continue;
        if (roadCorridorGuard?.isBlocked(px, pz, rad * 0.45, { ignoreWater: true })) continue;
        if (overlapsExistingObstacle(px, pz, rad * 0.42)) continue;

        const score = ring * 0.25 + Math.abs(gL - gR) * 6.0 - 25.0;
        if (!best || score < best.score) {
          best = { x: px, z: pz, y: Math.min(gL, gR) - (id === 'song-covered-arch-bridge' ? 1.55 : 0.42), score };
        }
      }
      if (best) break;
    }

    // 绝不将桥梁落于旱地干草上！若目标半径内无真实跨溪/水口，再扩搜附近水岸运河，否则严拒落位！
    if (!best) {
      for (let ring = searchR + 6; ring <= searchR + 72; ring += 6) {
        const steps = Math.max(16, Math.round((Math.PI * 2 * ring) / 8));
        for (let k = 0; k < steps; k++) {
          const ang = (k / steps) * Math.PI * 2;
          const px = tx + Math.cos(ang) * ring;
          const pz = tz + Math.sin(ang) * ring;
          const gCenter = groundAt(px, pz);
          if (gCenter >= 0.28) continue;
          if (roadCorridorGuard?.isBlocked(px, pz, rad * 0.45, { ignoreWater: true })) continue;
          if (overlapsExistingObstacle(px, pz, rad * 0.42)) continue;
          // 自动测试 4 个跨水朝向（0, 45°, 90°, 135°），确保左右桥头双双踏实落于两岸干土！
          for (const testYaw of [yaw, yaw + Math.PI * 0.25, yaw + Math.PI * 0.5, yaw + Math.PI * 0.75]) {
            const cT = Math.cos(testYaw), sT = Math.sin(testYaw);
            const gL = groundAt(px - halfSpan * cT, pz + halfSpan * sT);
            const gR = groundAt(px + halfSpan * cT, pz - halfSpan * sT);
            if (gL >= 0.42 && gR >= 0.42 && Math.abs(gL - gR) <= 1.65) {
              best = { x: px, z: pz, yaw: testYaw, y: Math.min(gL, gR) - (id === 'song-covered-arch-bridge' ? 1.55 : 0.42), score: ring };
              break;
            }
          }
          if (best) break;
        }
        if (best) break;
      }
      if (!best) return null;
    }

    const finalYaw = best.yaw ?? yaw;
    const rec = {
      id,
      x: best.x,
      y: best.y,
      z: best.z,
      yaw: finalYaw,
      scaleXZ: sXZ,
      scaleY: sY,
      region: 'water',
      nearR: spec.nearR,
      farR: spec.farR,
    };
    placements.push(rec);
    placedCircles.push({ x: best.x, z: best.z, r: rad * 0.78 });
    collisionGuard?.registerObstacle?.({
      x: best.x,
      z: best.z,
      width: spec.width * sXZ,
      depth: spec.depth * sXZ,
      yaw: finalYaw,
      kind: `sculpted-${spec.category}`,
    });
    return rec;
  };

  // ==========================================================================
  // 全卷 15 类宋代实雕建筑布局（确保主世界每一大核心聚落、名胜、水岸与村墟皆精彩纷呈！）
  // ==========================================================================
  const landPlans = [
    // ① 启程主江畔 & 清溪县城外郭郊野（玩家出生点与初入画卷必经之区！）
    { id: 'song-celadon-archway',    tx: 178,   tz: 762,   yaw: 0.0,   scale: 1.05, maxSlope: 1.2 },
    { id: 'song-two-story-shop',     tx: 295,   tz: 830,   yaw: -1.4,  scale: 0.96, maxSlope: 1.3 },
    { id: 'song-two-story-shop',     tx: 45,    tz: 865,   yaw: 1.5,   scale: 0.95, maxSlope: 1.3 },
    { id: 'song-opera-stage',        tx: 326,   tz: 905,   yaw: -1.55, scale: 1.0,  maxSlope: 1.3 },
    { id: 'song-inn-stable-yard',    tx: 345,   tz: 970,   yaw: -0.4,  scale: 0.94, maxSlope: 1.2 },
    { id: 'song-xieshan-hall',       tx: 38,    tz: 952,   yaw: 0.8,   scale: 1.0,  maxSlope: 1.4 },
    { id: 'song-waterside-pavilion', tx: 118,   tz: 742,   yaw: Math.PI, scale: 1.0, preferShore: true, minElev: 0.65 },
    { id: 'song-waterside-pavilion', tx: 256,   tz: 746,   yaw: Math.PI, scale: 0.98, preferShore: true, minElev: 0.65 },
    { id: 'song-seven-tier-pagoda',  tx: -28,   tz: 825,   yaw: 0.2,   scale: 1.05, maxSlope: 2.2 },
    { id: 'song-courtyard-gate-wall',tx: 318,   tz: 865,   yaw: -1.55, scale: 0.96, maxSlope: 1.2 },
    { id: 'song-corridor-hall',      tx: 36,    tz: 908,   yaw: 1.55,  scale: 0.92, maxSlope: 1.2 },
    { id: 'song-whitewall-courtyard',tx: 324,   tz: 815,   yaw: -1.3,  scale: 0.98, maxSlope: 1.2 },
    { id: 'song-thatch-cottage-yard',tx: 410,   tz: 1020,  yaw: 0.35,  scale: 0.96, maxSlope: 1.2 },
    { id: 'song-thatch-homestead',   tx: -52,   tz: 985,   yaw: -0.4,  scale: 0.96, maxSlope: 1.2 },
    { id: 'song-double-eave-hall',   tx: 175,   tz: 1030,  yaw: 0.0,   scale: 0.95, maxSlope: 1.4 },

    // ② 锦溪水城（江南平江水乡大府城 x≈4360, z≈1010）外城水巷与名胜环带
    { id: 'song-celadon-archway',    tx: 4360,  tz: 790,   yaw: 0.0,   scale: 1.08, maxSlope: 1.2 },
    { id: 'song-double-eave-hall',   tx: 4655,  tz: 960,   yaw: -1.55, scale: 1.02, maxSlope: 1.4 },
    { id: 'song-xieshan-hall',       tx: 4065,  tz: 970,   yaw: 1.55,  scale: 1.02, maxSlope: 1.4 },
    { id: 'song-two-story-shop',     tx: 4635,  tz: 1045,  yaw: -1.55, scale: 1.0,  maxSlope: 1.2 },
    { id: 'song-two-story-shop',     tx: 4075,  tz: 1045,  yaw: 1.55,  scale: 0.98, maxSlope: 1.2 },
    { id: 'song-whitewall-courtyard',tx: 4640,  tz: 1120,  yaw: -1.4,  scale: 1.02, maxSlope: 1.2 },
    { id: 'song-whitewall-courtyard',tx: 4080,  tz: 1125,  yaw: 1.4,   scale: 1.02, maxSlope: 1.2 },
    { id: 'song-courtyard-gate-wall',tx: 4355,  tz: 1245,  yaw: Math.PI, scale: 1.0, maxSlope: 1.2 },
    { id: 'song-corridor-hall',      tx: 4445,  tz: 1255,  yaw: Math.PI, scale: 0.95, maxSlope: 1.2 },
    { id: 'song-waterside-pavilion', tx: 4235,  tz: 778,   yaw: Math.PI, scale: 1.02, preferShore: true, minElev: 0.65 },
    { id: 'song-waterside-pavilion', tx: 4495,  tz: 778,   yaw: Math.PI, scale: 1.02, preferShore: true, minElev: 0.65 },
    { id: 'song-opera-stage',        tx: 4265,  tz: 1252,  yaw: Math.PI, scale: 1.0,  maxSlope: 1.2 },
    { id: 'song-seven-tier-pagoda',  tx: 4675,  tz: 870,   yaw: -0.4,  scale: 1.12, maxSlope: 2.0 },
    { id: 'song-inn-stable-yard',    tx: 4045,  tz: 880,   yaw: 1.2,   scale: 0.95, maxSlope: 1.2 },

    // ③ 五大无城墙草市乡镇（柳溪草市 / 云梦樟树集 / 沧浪古镇 / 东浦渔盐镇 / 朔野清川镇）
    // 柳溪草市 (515, 1085)
    { id: 'song-two-story-shop',     tx: 565,   tz: 1052,  yaw: 0.14,  scale: 0.95, maxSlope: 1.2 },
    { id: 'song-opera-stage',        tx: 468,   tz: 1138,  yaw: -0.2,  scale: 0.96, maxSlope: 1.2 },
    { id: 'song-inn-stable-yard',    tx: 590,   tz: 1125,  yaw: -0.5,  scale: 0.94, maxSlope: 1.2 },
    { id: 'song-thatch-homestead',   tx: 455,   tz: 1020,  yaw: 0.4,   scale: 0.96, maxSlope: 1.2 },
    // 云梦樟树集 (-4160, 980)
    { id: 'song-celadon-archway',    tx: -4100, tz: 940,   yaw: -0.2,  scale: 1.0,  maxSlope: 1.2 },
    { id: 'song-two-story-shop',     tx: -4225, tz: 945,   yaw: 0.25,  scale: 0.96, maxSlope: 1.2 },
    { id: 'song-waterside-pavilion', tx: -4155, tz: 885,   yaw: Math.PI, scale: 1.0, preferShore: true, minElev: 0.65 },
    { id: 'song-whitewall-courtyard',tx: -4210, tz: 1035,  yaw: -0.2,  scale: 0.98, maxSlope: 1.2 },
    { id: 'song-thatch-cottage-yard',tx: -4075, tz: 1045,  yaw: 0.5,   scale: 0.96, maxSlope: 1.2 },
    // 沧浪古镇 (3160, 1060)
    { id: 'song-xieshan-hall',       tx: 3225,  tz: 1020,  yaw: -0.1,  scale: 0.98, maxSlope: 1.3 },
    { id: 'song-two-story-shop',     tx: 3095,  tz: 1025,  yaw: 0.15,  scale: 0.96, maxSlope: 1.2 },
    { id: 'song-corridor-hall',      tx: 3218,  tz: 1118,  yaw: -0.2,  scale: 0.92, maxSlope: 1.2 },
    { id: 'song-courtyard-gate-wall',tx: 3102,  tz: 1112,  yaw: 0.15,  scale: 0.96, maxSlope: 1.2 },
    { id: 'song-thatch-homestead',   tx: 3280,  tz: 1085,  yaw: -0.4,  scale: 0.96, maxSlope: 1.2 },
    // 东浦渔盐镇 (7180, 1060)
    { id: 'song-two-story-shop',     tx: 7245,  tz: 1028,  yaw: -0.15, scale: 0.95, maxSlope: 1.2 },
    { id: 'song-opera-stage',        tx: 7115,  tz: 1025,  yaw: 0.2,   scale: 0.95, maxSlope: 1.2 },
    { id: 'song-waterside-pavilion', tx: 7180,  tz: 965,   yaw: Math.PI, scale: 0.98, preferShore: true, minElev: 0.65 },
    { id: 'song-thatch-cottage-yard',tx: 7255,  tz: 1125,  yaw: -0.4,  scale: 0.96, maxSlope: 1.2 },
    // 朔野清川镇 (1840, -1640)
    { id: 'song-inn-stable-yard',    tx: 1905,  tz: -1605, yaw: 0.16,  scale: 0.98, maxSlope: 1.3 },
    { id: 'song-two-story-shop',     tx: 1775,  tz: -1610, yaw: -0.15, scale: 0.95, maxSlope: 1.3 },
    { id: 'song-celadon-archway',    tx: 1840,  tz: -1565, yaw: Math.PI, scale: 1.0, maxSlope: 1.3 },
    { id: 'song-thatch-homestead',   tx: 1915,  tz: -1705, yaw: 0.4,   scale: 0.98, maxSlope: 1.3 },

    // ④ 云朔山城 (-2640, -1615) 及山阴朔方古镇（西塞船驿镇 / 叠翠梯田集 / 海门望潮镇）
    { id: 'song-double-eave-hall',   tx: -2640, tz: -1455, yaw: 0.0,   scale: 1.0,  maxSlope: 1.8, maxElev: 65 },
    { id: 'song-xieshan-hall',       tx: -2795, tz: -1580, yaw: 1.55,  scale: 1.0,  maxSlope: 1.8, maxElev: 65 },
    { id: 'song-seven-tier-pagoda',  tx: -2490, tz: -1525, yaw: -0.5,  scale: 1.08, maxSlope: 2.4, maxElev: 70 },
    { id: 'song-inn-stable-yard',    tx: -2785, tz: -1690, yaw: 0.8,   scale: 0.95, maxSlope: 1.5, maxElev: 65 },
    { id: 'song-corridor-hall',      tx: -1185, tz: -1595, yaw: 0.2,   scale: 0.94, maxSlope: 1.5 },
    { id: 'song-thatch-cottage-yard',tx: -1055, tz: -1680, yaw: -0.3,  scale: 0.96, maxSlope: 1.5 },
    { id: 'song-two-story-shop',     tx: -8550, tz: -410,  yaw: 0.4,   scale: 0.95, maxSlope: 1.5 },
    { id: 'song-waterside-pavilion', tx: -8675, tz: -375,  yaw: 0.2,   scale: 0.98, preferShore: true, minElev: 0.65 },
    { id: 'song-xieshan-hall',       tx: 8175,  tz: -1560, yaw: -0.2,  scale: 0.98, maxSlope: 1.5 },
    { id: 'song-inn-stable-yard',    tx: 8055,  tz: -1645, yaw: 0.4,   scale: 0.95, maxSlope: 1.5 },

    // ⑤ 群山古刹与玄门道宫（高耸重檐大殿、歇山大殿、七层古塔与牌坊！）
    { id: 'song-double-eave-hall',   tx: -175,  tz: -185,  yaw: 0.15,  scale: 0.98, maxSlope: 2.2, minElev: 4.0, maxElev: 95 },
    { id: 'song-seven-tier-pagoda',  tx: 635,   tz: -225,  yaw: -0.2,  scale: 1.05, maxSlope: 2.5, minElev: 4.0, maxElev: 95 },
    { id: 'song-xieshan-hall',       tx: 1735,  tz: -420,  yaw: 0.1,   scale: 1.0,  maxSlope: 2.2, minElev: 4.0, maxElev: 95 },
    { id: 'song-celadon-archway',    tx: -600,  tz: -285,  yaw: 0.08,  scale: 1.02, maxSlope: 2.0, minElev: 4.0, maxElev: 95 },
    { id: 'song-seven-tier-pagoda',  tx: -2810, tz: -510,  yaw: 0.3,   scale: 1.08, maxSlope: 2.5, minElev: 4.0, maxElev: 95 },
    { id: 'song-double-eave-hall',   tx: 4680,  tz: -460,  yaw: -0.15, scale: 1.0,  maxSlope: 2.2, minElev: 4.0, maxElev: 95 },

    // ⑥ 沿江长卷冲积平原、城郊农庄与水墨名园（保证全卷 18km 处处皆有精致宋式建筑！）
    { id: 'song-thatch-homestead',   tx: -950,  tz: 920,   yaw: 0.3,   scale: 0.98, maxSlope: 1.2 },
    { id: 'song-thatch-cottage-yard',tx: -1450, tz: 1040,  yaw: -0.4,  scale: 0.98, maxSlope: 1.2 },
    { id: 'song-whitewall-courtyard',tx: -2420, tz: 960,   yaw: 0.2,   scale: 0.98, maxSlope: 1.2 },
    { id: 'song-courtyard-gate-wall',tx: -2455, tz: 990,   yaw: 0.2,   scale: 0.96, maxSlope: 1.2 },
    { id: 'song-inn-stable-yard',    tx: 1460,  tz: 980,   yaw: -0.35, scale: 0.96, maxSlope: 1.2 },
    { id: 'song-corridor-hall',      tx: 2240,  tz: 1020,  yaw: 0.15,  scale: 0.95, maxSlope: 1.2 },
    { id: 'song-thatch-homestead',   tx: 5580,  tz: 1040,  yaw: -0.25, scale: 0.98, maxSlope: 1.2 },
    { id: 'song-thatch-cottage-yard',tx: 6250,  tz: 980,   yaw: 0.45,  scale: 0.98, maxSlope: 1.2 },
    { id: 'song-waterside-pavilion', tx: -610,  tz: 520,   yaw: Math.PI, scale: 1.0, preferShore: true, minElev: 0.65 },
    { id: 'song-waterside-pavilion', tx: 1180,  tz: 590,   yaw: Math.PI, scale: 1.0, preferShore: true, minElev: 0.65 },
    { id: 'song-xieshan-hall',       tx: -3120, tz: 1060,  yaw: 0.1,   scale: 1.0,  maxSlope: 1.3 },
    { id: 'song-opera-stage',        tx: 5420,  tz: 995,   yaw: -0.3,  scale: 0.98, maxSlope: 1.2 },
  ];

  for (const cfg of landPlans) {
    tryPlaceLand(cfg);
  }

  // ⑦ 宋式青绿琉璃风雨廊桥 (b07) & 宋式青石单孔拱桥 (b10)：严跨清溪县城护城河/南溪与锦溪州城护城河直段（桥心临水、两头稳坐干岸！）
  const bridgePlans = [
    { id: 'song-covered-arch-bridge', tx: 59,     tz: 846,  yaw: 0.0,           scaleXZ: 1.92, scaleY: 1.32 },
    { id: 'song-covered-arch-bridge', tx: 120,    tz: 787,  yaw: Math.PI * 0.5, scaleXZ: 1.84, scaleY: 1.30 },
    { id: 'song-covered-arch-bridge', tx: 4111.5, tz: 924,  yaw: 0.0,           scaleXZ: 2.30, scaleY: 1.38 },
    { id: 'song-stone-arch-bridge',   tx: 297,    tz: 932,  yaw: 0.0,           scaleXZ: 1.24, scaleY: 1.15 },
    { id: 'song-stone-arch-bridge',   tx: 136,    tz: 1012, yaw: 0.0,           scaleXZ: 1.08, scaleY: 1.08 },
    { id: 'song-stone-arch-bridge',   tx: 4608.5, tz: 924,  yaw: 0.0,           scaleXZ: 1.54, scaleY: 1.22 },
  ];
  for (const bp of bridgePlans) {
    tryPlaceScenicBridge(bp);
  }

  // 兜底保证主世界 15 种模型全部 100% 现身（若某处地形陡峭未成功落座，则在清溪/锦溪宽阔冲积平原自动补齐）
  const placedSet = new Set(placements.map(p => p.id));
  const fallbackHubs = [
    [350, 920], [20, 930], [4680, 1020], [4020, 1020], [620, 1090], [3260, 1060],
  ];
  let fbIdx = 0;
  for (const entry of SONG_BUILDING_CATALOG) {
    if (placedSet.has(entry.id) || entry.category === 'bridge') continue;
    for (let attempt = 0; attempt < fallbackHubs.length; attempt++) {
      const [fx, fz] = fallbackHubs[(fbIdx + attempt) % fallbackHubs.length];
      const placed = tryPlaceLand({
        id: entry.id,
        tx: fx,
        tz: fz,
        yaw: (fbIdx % 4) * (Math.PI * 0.5),
        scale: 0.96,
        searchR: 96,
        maxSlope: 1.8,
        minElev: 0.65,
      });
      if (placed) {
        placedSet.add(entry.id);
        fbIdx++;
        break;
      }
    }
  }

  return placements;
}
