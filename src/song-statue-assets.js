import * as THREE from 'three/webgpu';
import { createSongGLTFLoader } from './gltf-loader-factory.js';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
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
const mountStats = { requested: 0, mounted: 0, failed: 0, byKey: {}, lastError: null };
let statueLoadChain = Promise.resolve();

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
  const hasRough = Boolean(srcMat.roughnessMap);
  const hasMetal = Boolean(srcMat.metalnessMap);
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
    emissive: srcMat.map ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    emissiveMap: srcMat.map || null,
    emissiveIntensity: srcMat.map ? 0.09 : 0.0,
    side: THREE.FrontSide,
  });
  mat.needsUpdate = true;
  return mat;
}

export function loadSongStatueAsset(key) {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const spec = SONG_STATUE_MANIFEST[key];
  if (!spec) return Promise.resolve(null);
  if (statueCache.has(key)) return statueCache.get(key);

  // 逐帧串行队列 + 遵循主世界启动闸门：避免 10 尊高精 Draco+WebP PBR 雕像在开屏期抢占 createWorld 与 WebGPU precompile 队列！
  const p = statueLoadChain.then(async () => {
    await waitForAsyncBootGate();
    await yieldNextFrame();
    return new Promise(resolve => {
      const loader = createSongGLTFLoader();
      loader.load(
        spec.url,
        async gltf => {
          try {
            const root = gltf.scene || gltf.scenes?.[0];
            if (!root) {
              mountStats.lastError = `empty-gltf:${key}`;
              resolve(null);
              return;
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
              obj.material = Array.isArray(obj.material)
                ? obj.material.map(upgradeStatueMaterial)
                : upgradeStatueMaterial(obj.material);
              obj.castShadow = false;
              obj.receiveShadow = true;
              obj.userData.noConsolidate = true;
              meshCount++;
            });

            if (!meshCount) {
              mountStats.lastError = `no-mesh:${key}`;
              resolve(null);
              return;
            }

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

            await yieldNextFrame();
            await precompileObjectAsync(template);
            await yieldNextFrame();
            resolve({
              key,
              template,
              dims: {
                x: size.x * invH,
                y: 1.0,
                z: size.z * invH,
              },
            });
          } catch (err) {
            mountStats.lastError = `parse:${key}:${err?.message || err}`;
            resolve(null);
          }
        },
        undefined,
        err => {
          mountStats.lastError = `load:${key}:${err?.message || err}`;
          resolve(null);
        },
      );
    });
  });

  statueLoadChain = p.catch(() => {});
  statueCache.set(key, p);
  return p;
}

/**
 * 在佛寺/道观大殿内挂载 3D 精雕 PBR 神像（自动按殿高与净宽安全适配缩放，加载完毕后无缝隐藏程序化占位神像）。
 * 严防静态合批与空组裁剪吞噬：
 *   - socket 标记 keepEmpty + noConsolidate，避免 consolidate() / consolidateGroupByMaterial() 删除空挂点；
 *   - fallbackGroup 全子树标记 noConsolidate + keepEmpty，确保占位程序化神像绝不被烘烤进合批块；
 *   - 异步挂载完毕后主动刷新 socket/inst 世界矩阵（无视外层 freezeStaticSubtree 冻结），并彻底移除占位组零多余 Draw Call！
 */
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
    const inst = asset.template.clone(true);
    inst.scale.setScalar(sc);
    if (castShadow || !frustumCulled) {
      inst.traverse(o => {
        if (!o.isMesh) return;
        if (castShadow) o.castShadow = true;
        if (!frustumCulled) o.frustumCulled = false;
      });
    }
    inst.updateMatrix();
    socket.add(inst);
    // 兼容外层静态合批后的 freezeStaticSubtree：强制自顶向下结算 socket 与 inst 世界矩阵！
    socket.updateMatrix();
    socket.updateWorldMatrix(true, false);
    THREE.Object3D.prototype.updateMatrixWorld.call(inst, true);

    if (fallbackGroup) {
      fallbackGroup.visible = false;
      fallbackGroup.parent?.remove(fallbackGroup);
    }
    mountStats.mounted++;
    mountStats.byKey[key] = (mountStats.byKey[key] || 0) + 1;
  });

  return socket;
}
