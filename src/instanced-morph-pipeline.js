import * as THREE from 'three/webgpu';
import { computeWeldedSmoothNormals, bakeSkinnedClipToMorphTargets, bakeCrowdPose } from './world/morph-bake.js';
export { computeWeldedSmoothNormals, bakeSkinnedClipToMorphTargets };
import { streamCrowdPose } from './world/morph-stream.js';
import { walkingCrowd, walkDriver } from './tsl/walking-crowd.js';
export { walkingCrowd };
import { captureClipPose } from './world/clip-pose.js';
import { carriageRanges } from './world/carriage-detail.js';
import { courtRobes } from './song-court-colours.js';
import { paceWalker } from './world/walker-pace.js';
import {
  Fn,
  If,
  uv,
  step,
  smoothstep,
  float,
  vec3,
  mix,
  dot,
  abs,
  sin,
  cos,
  max,
  clamp,
  uniform,
  attribute,
  positionLocal,
  normalLocal,
  texture,
  materialReference,
  diffuseColor,
  vertexColor,
  instanceColor,
} from 'three/tsl';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { createGroundShade, projectLocalContacts } from './ground-shade.js';
import { createSongGLTFLoader, downscaleMaterialTextures } from './gltf-loader-factory.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { SongStandardNodeMaterial, makeClothMaskDiffuseResolver } from './tsl/material-base.js';
import { precompileObjectAsync } from './tsl/webgpu-core.js';
import { coachBlocks } from './tsl/outdoor-blocks.js';
import {
  computeCitizenParametricDNA,
  attachParametricRigKit,
  applyParametricDNAFrame,
  applyPerformanceChoreography,
  createParametricAccessoryWarmupGroup,
} from './song-character-parametric.js';

// ============================================================================
// WebGPU 原生「InstancedMesh Morph 动画池 + FBX/GLB 骨骼加载 + 骨骼重定向烘焙」统一管线
// 深度融合 Three.js 三大官方范式并全面适配 WebGPU r188dev + TSL：
//  1. webgl_instancing_morph.html  -> InstancedMesh.setMorphAt() + GPU morphTexture，
//     单 Draw Call 渲染数百匹写实奔马 / 飞鹤 / 江鸥 / 白鸽 / 犬狐与数千宋代人物！
//  2. webgl_loader_fbx.html        -> FBXLoader / GLTFLoader + SkeletonUtils.clone +
//     AnimationMixer 近景真骨骼 LOD 池（相机 38m 内自动接管最近实体，远景零开销退回 Morph！）
//  3. webgpu_animation_retargeting -> SkeletonUtils.retargetClip() 通用重定向与离线/加载期
//     骨骼动画自动烘焙至 Morph Targets，支持随时放入自定义宋代人物/动物 .glb / .fbx！
// ============================================================================

let cachedPBRTextures = null;

// 主世界启动闸门：允许 index.html 在开屏 0%->100% 揭幕期间暂缓 60+ 个异步 GLB 下载与 25× CPU 蒙皮烘焙，
// 揭幕后再分帧流式加载，彻底避免启动期间抢占主线程与 100% 处同步编译冻结！（汴梁等未加闸页面不受影响）
let _bootGatePromise = null;
let _resolveBootGate = null;
export function deferAsyncAssetPacksUntilBootComplete() {
  if (_bootGatePromise) return;
  _bootGatePromise = new Promise(resolve => { _resolveBootGate = resolve; });
}
export function releaseAsyncAssetPacksAfterBoot() {
  if (_resolveBootGate) {
    const fn = _resolveBootGate;
    _resolveBootGate = null;
    fn();
  }
}
export function waitForAsyncBootGate() {
  return _bootGatePromise || Promise.resolve();
}
// A transfer already owns the upload budget. Keep existing actors and
// their animations live, but defer the next model, bitmap or pose batch.
// Each realm has its own module instance, so a parked scroll cannot hold
// up the population at the other end of the portal.
let paused, resume;
export function pauseCrowdStreaming(value) {
  if (value) {
    if (!paused) paused = new Promise(resolve => { resume = resolve; });
  } else if (paused) {
    paused = null;
    resume();
    resume = null;
  }
}
export async function waitForCrowdStream() {
  while (paused) await paused;
}
export async function yieldMacro() {
  await new Promise(resolve => typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(() => setTimeout(resolve, 10))
    : setTimeout(resolve, 0));
  await waitForCrowdStream();
}

/**
 * 程序化生成宋代丝绸暗纹织锦 & 动物皮毛/羽翎 PBR 法线/凹凸/粗糙度贴图（零外网依赖、Node 测试安全！）
 */
export function createSongCrowdPBRTextures() {
  if (cachedPBRTextures) return cachedPBRTextures;
  const makeTex = (size, sample) => {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const val = Math.max(0, Math.min(255, Math.round(sample(u, v) * 255)));
        const idx = (y * size + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  };

  // 宋锦斜纹暗花 + 柔和垂褶织物凹凸贴图（彻底消除哑光「纸扎人」塑料/白坯感！）
  const silkBump = makeTex(128, (u, v) => {
    const twill = Math.sin((u * 48 + v * 48) * Math.PI * 2) * 0.14;
    const weft = Math.sin(v * 64 * Math.PI * 2) * 0.08;
    const damask = Math.sin(u * 12 * Math.PI * 2) * Math.cos(v * 12 * Math.PI * 2) * 0.16;
    const fold = Math.sin(u * 6 * Math.PI * 2 + Math.sin(v * 4 * Math.PI * 2) * 0.6) * 0.14;
    return 0.54 + twill + weft + damask + fold;
  });
  silkBump.repeat.set(3, 3);

  // 丝绸微光粗糙度贴图（凸起织纹微亮 0.50，褶皱暗部柔和 0.78，丝帛立体层次分明）
  const silkRough = makeTex(128, (u, v) => {
    const sheen = Math.sin((u * 12 + v * 12) * Math.PI * 2) * 0.09;
    const fold = Math.sin(u * 6 * Math.PI * 2) * 0.10;
    return 0.64 + sheen + fold;
  });
  silkRough.repeat.set(3, 3);

  // 动物皮毛与羽翎细密纤维纹理（令 Horse.glb / Stork.glb / Fox.glb 富有真实毛羽光泽）
  const furBump = makeTex(128, (u, v) => {
    const strand = Math.sin(u * 72 * Math.PI * 2 + Math.sin(v * 14 * Math.PI * 2) * 2.2) * 0.20;
    const layer = Math.sin(v * 28 * Math.PI * 2) * 0.12;
    const grain = Math.sin((u * 37 - v * 53) * Math.PI * 2) * 0.08;
    return 0.52 + strand + layer + grain;
  });
  furBump.repeat.set(4, 4);

  cachedPBRTextures = { silkBump, silkRough, furBump };
  return cachedPBRTextures;
}

/**
 * 归一化官方 / 外部 Morph Target GLB 几何体（同步缩放/旋转基础顶点与全部相对 Morph 关键帧 + 重算平滑法线 + 宋画配色校准！）
 */
export function normalizeMorphGLBGeometry(rawGeo, {
  targetHeight = null,
  targetSpan = null,
  rotY = 0,
  alignMinYToZero = true,
  smoothNormals = true,
  coatNormalize = false,
  palette = null,
  synthesizeStandingBase = false,
} = {}) {
  const geo = rawGeo.clone();
  const posAttr = geo.attributes.position;
  const vCount = posAttr.count;
  const morphPosList = geo.morphAttributes.position || [];
  const isRelative = geo.morphTargetsRelative !== false;

  // 计算基础包围盒（兼容原始非米制单位，如 Horse.glb 182 单位 -> 1.62m）
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < vCount; i++) {
    const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }

  // 防动画帧脚蹄陷地：统计基础帧 + 全部 Morph 帧的全局最低 Y（确保 Horse.glb 等奔跑时蹄底绝不下穿 y=0！）
  let globalMinY = minY;
  if (alignMinYToZero && morphPosList.length > 0) {
    for (let m = 0; m < morphPosList.length; m++) {
      const srcM = morphPosList[m];
      for (let i = 0; i < vCount; i++) {
        const fy = isRelative ? (posAttr.getY(i) + srcM.getY(i)) : srcM.getY(i);
        if (fy < globalMinY) globalMinY = fy;
      }
    }
  }

  let scale = 1.0;
  if (targetHeight && (maxY - minY) > 1e-4) {
    scale = targetHeight / (maxY - minY);
  } else if (targetSpan && Math.max(maxX - minX, maxZ - minZ) > 1e-4) {
    scale = targetSpan / Math.max(maxX - minX, maxZ - minZ);
  }

  const cx = (minX + maxX) * 0.5;
  const cy = alignMinYToZero ? globalMinY : (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);

  // 1) 变换基础顶点
  let newBase = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const x0 = (posAttr.getX(i) - cx) * scale;
    const y0 = (posAttr.getY(i) - cy) * scale;
    const z0 = (posAttr.getZ(i) - cz) * scale;
    newBase[i * 3] = x0 * cosR + z0 * sinR;
    newBase[i * 3 + 1] = y0;
    newBase[i * 3 + 2] = -x0 * sinR + z0 * cosR;
  }

  // 2) 预计算全部绝对变换后的 Morph 关键帧
  const absFrames = [];
  for (let m = 0; m < morphPosList.length; m++) {
    const srcM = morphPosList[m];
    const absArr = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      if (isRelative) {
        const dx0 = srcM.getX(i) * scale;
        const dy0 = srcM.getY(i) * scale;
        const dz0 = srcM.getZ(i) * scale;
        absArr[i * 3] = newBase[i * 3] + (dx0 * cosR + dz0 * sinR);
        absArr[i * 3 + 1] = newBase[i * 3 + 1] + dy0;
        absArr[i * 3 + 2] = newBase[i * 3 + 2] + (-dx0 * sinR + dz0 * cosR);
      } else {
        const fx0 = (srcM.getX(i) - cx) * scale;
        const fy0 = (srcM.getY(i) - cy) * scale;
        const fz0 = (srcM.getZ(i) - cz) * scale;
        absArr[i * 3] = fx0 * cosR + fz0 * sinR;
        absArr[i * 3 + 1] = fy0;
        absArr[i * 3 + 2] = -fx0 * sinR + fz0 * cosR;
      }
    }
    absFrames.push(absArr);
  }

  // 2B) 四蹄着地驻立基准态合成（解决 Horse.glb 默认基础帧是凌空飞奔剪刀腿、停下后悬空劈叉的问题！）
  // 直接从 15 个真实艺术家雕刻帧中提取各条腿承重垂直落地帧（FL=f1, FR=f4, HL=f12, HR=f14）与平静躯干帧（f11），
  // 肩髋过渡带平滑插值、四蹄精准贴零（y=0.000）、尾巴自然垂落；奔跑时 morph=1 仍 100% 还原原始奔腾帧！
  if (synthesizeStandingBase && absFrames.length >= 15) {
    const avgX = new Float32Array(vCount);
    const avgY = new Float32Array(vCount);
    const avgZ = new Float32Array(vCount);
    const invM = 1 / absFrames.length;
    for (let m = 0; m < absFrames.length; m++) {
      const f = absFrames[m];
      for (let i = 0; i < vCount; i++) {
        avgX[i] += f[i * 3] * invM;
        avgY[i] += f[i * 3 + 1] * invM;
        avgZ[i] += f[i * 3 + 2] * invM;
      }
    }
    const fTorso = absFrames[11];
    const fFL = absFrames[1];
    const fFR = absFrames[4];
    const fHL = absFrames[12];
    const fHR = absFrames[14];

    // 统计每条承重腿在选定帧的最低蹄底高度，精确归零着地
    const minLimbY = { FL: Infinity, FR: Infinity, HL: Infinity, HR: Infinity };
    for (let i = 0; i < vCount; i++) {
      if (avgY[i] >= 0.72) continue;
      if (avgZ[i] >= 0) {
        if (avgX[i] < 0) minLimbY.FL = Math.min(minLimbY.FL, fFL[i * 3 + 1]);
        else minLimbY.FR = Math.min(minLimbY.FR, fFR[i * 3 + 1]);
      } else {
        if (avgX[i] < 0) minLimbY.HL = Math.min(minLimbY.HL, fHL[i * 3 + 1]);
        else minLimbY.HR = Math.min(minLimbY.HR, fHR[i * 3 + 1]);
      }
    }
    for (const k of ['FL', 'FR', 'HL', 'HR']) {
      if (!Number.isFinite(minLimbY[k])) minLimbY[k] = 0;
    }

    const standing = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      const ax = avgX[i], ay = avgY[i], az = avgZ[i];
      const wLimb = 1.0 - THREE.MathUtils.smoothstep(ay, 0.70, 0.96);
      const wFoot = 1.0 - THREE.MathUtils.smoothstep(ay, 0.14, 0.78);
      let srcL = fTorso;
      let yDrop = 0;
      let xSpread = 0;
      if (az >= 0) {
        if (ax < 0) { srcL = fFL; yDrop = minLimbY.FL; }
        else { srcL = fFR; yDrop = minLimbY.FR; xSpread = 0.062; }
      } else {
        if (ax < 0) { srcL = fHL; yDrop = minLimbY.HL; }
        else { srcL = fHR; yDrop = minLimbY.HR; }
      }
      let sx = THREE.MathUtils.lerp(fTorso[i * 3], srcL[i * 3], wLimb) + xSpread * wFoot;
      let sy = THREE.MathUtils.lerp(fTorso[i * 3 + 1], srcL[i * 3 + 1], wLimb) - yDrop * wFoot;
      let sz = THREE.MathUtils.lerp(fTorso[i * 3 + 2], srcL[i * 3 + 2], wLimb);

      // 静止站立时马尾自然低垂，不再像狂奔时水平飞扬
      if (az < -0.94 && ay > 0.65) {
        const tailT = THREE.MathUtils.smoothstep(-az, 0.94, 1.32);
        sy -= tailT * 0.34;
        sz += tailT * 0.16;
      }
      standing[i * 3] = sx;
      standing[i * 3 + 1] = Math.max(0.0, sy);
      standing[i * 3 + 2] = sz;
    }
    newBase = standing;
  }

  const basePosAttr = new THREE.Float32BufferAttribute(newBase, 3);
  geo.setAttribute('position', basePosAttr);

  // 2C) 基于最终基准顶点重算平滑法线与全部相对 Morph 增量（morphTargetsRelative = true！）
  const newMorphPos = [];
  const newMorphNorm = [];
  const baseNormals = smoothNormals
    ? computeWeldedSmoothNormals(basePosAttr, geo.index, null, 400)
    : null;
  if (baseNormals) {
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(baseNormals, 3));
  } else {
    geo.computeVertexNormals();
  }

  const frameNormTmp = new Float32Array(vCount * 3);
  for (let m = 0; m < absFrames.length; m++) {
    const absArr = absFrames[m];
    const deltaArr = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount * 3; i++) {
      deltaArr[i] = absArr[i] - newBase[i];
    }
    newMorphPos.push(new THREE.Float32BufferAttribute(deltaArr, 3));

    if (smoothNormals && baseNormals) {
      const fPosAttr = new THREE.Float32BufferAttribute(absArr, 3);
      computeWeldedSmoothNormals(fPosAttr, geo.index, frameNormTmp, 400);
      const normDelta = new Float32Array(vCount * 3);
      for (let k = 0; k < vCount * 3; k++) {
        normDelta[k] = frameNormTmp[k] - baseNormals[k];
      }
      newMorphNorm.push(new THREE.Float32BufferAttribute(normDelta, 3));
    }
  }

  geo.morphAttributes.position = newMorphPos;
  if (newMorphNorm.length === newMorphPos.length) {
    geo.morphAttributes.normal = newMorphNorm;
  }
  geo.morphTargetsRelative = true;

  // 3) 顶点色规范化与宋画雅致配色重塑（让 Horse.glb 适配栗/枣/青骢/白马染色，让飞禽呈《瑞鹤图》宋韵羽色！）
  const hasColor = Boolean(geo.attributes.color);
  const colArr = new Float32Array(vCount * 3);
  const tmpC = new THREE.Color();
  const baseC = geo.attributes.color;
  for (let i = 0; i < vCount; i++) {
    let r = hasColor ? baseC.getX(i) : 0.85;
    let g = hasColor ? baseC.getY(i) : 0.85;
    let b = hasColor ? baseC.getZ(i) : 0.85;
    const py = newBase[i * 3 + 1];
    const px = Math.abs(newBase[i * 3]);
    const pz = newBase[i * 3 + 2];

    if (coatNormalize) {
      // Horse.glb 原始顶点色偏暗褐 [0.29,0.09,0.04]：提亮为柔和灰度明暗底色，保留黑鬃黑蹄层次并支持 instanceColor 多彩马色！
      const lum = r * 0.35 + g * 0.45 + b * 0.20;
      const shade = THREE.MathUtils.clamp(0.42 + lum * 2.1, 0.26, 1.0);
      const isDarkPoint = py < 0.22 || lum < 0.04;
      const f = isDarkPoint ? shade * 0.58 : shade * 0.96;
      r = f; g = f * 0.97; b = f * 0.92;
    } else if (palette === 'songCrane') {
      // 《瑞鹤图》雪白丹顶仙鹤：通体洁白微暖、翼梢墨黑、喙腿玄褐、顶冠一点丹红
      const wingTip = px > (targetSpan || 1.0) * 0.34;
      if (wingTip) { r = 0.16; g = 0.17; b = 0.19; }
      else if (pz > (targetSpan || 1.0) * 0.34) { r = 0.72; g = 0.34; b = 0.22; }
      else { r = 0.96; g = 0.95; b = 0.91; }
    } else if (palette === 'songGull') {
      // 汴河/江南雪翼江鸥：象牙白腹背 + 苍青灰翅羽 + 墨羽梢
      const wingTip = px > (targetSpan || 0.9) * 0.36;
      const wingMid = px > (targetSpan || 0.9) * 0.14;
      if (wingTip) { r = 0.22; g = 0.25; b = 0.29; }
      else if (wingMid) { r = 0.76; g = 0.80; b = 0.84; }
      else { r = 0.95; g = 0.94; b = 0.90; }
    } else if (palette === 'songPigeon') {
      // 东京城郭灵鸽：素雪鸽羽配灰蓝尾翼
      const tailOrTip = px > (targetSpan || 0.56) * 0.33 || pz < -(targetSpan || 0.56) * 0.28;
      if (tailOrTip) { r = 0.56; g = 0.60; b = 0.66; }
      else { r = 0.94; g = 0.93; b = 0.90; }
    }
    tmpC.setRGB(r, g, b);
    colArr[i * 3] = tmpC.r;
    colArr[i * 3 + 1] = tmpC.g;
    colArr[i * 3 + 2] = tmpC.b;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  if (!geo.attributes.uv) {
    // 若模型无 UV，按三面柱状投影补足 UV 供 PBR 皮毛/羽翎凹凸贴图采样
    const uvs = new Float32Array(vCount * 2);
    for (let i = 0; i < vCount; i++) {
      uvs[i * 2] = newBase[i * 3 + 2] * 1.4;
      uvs[i * 2 + 1] = newBase[i * 3 + 1] * 1.4 + newBase[i * 3] * 0.5;
    }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * 骨骼动画重定向并自动烘焙至 Morph Targets（参考 webgpu_animation_retargeting.html！）
 * 可将任意 Mixamo / 通用骨骼动作剪辑重定向到自定义宋代人物 SkinnedMesh 上！
 */
export function retargetAndBakeClip({
  targetRoot,
  targetSkinnedMesh,
  sourceSkinnedMesh,
  sourceClip,
  retargetOptions = {},
  bakeOptions = {},
}) {
  const retargetedClip = SkeletonUtils.retargetClip(
    targetSkinnedMesh,
    sourceSkinnedMesh,
    sourceClip,
    { hip: 'mixamorigHips', preserveMatrix: false, preservePosition: false, ...retargetOptions },
  );
  const baked = bakeSkinnedClipToMorphTargets(targetRoot, targetSkinnedMesh, retargetedClip, bakeOptions);
  return { ...baked, clip: retargetedClip };
}

/**
 * 为宋代次要人物几何体烘焙「8 帧真实多关节步行 Morph Targets」（彻底取代线性顶点错切纸片人！）：
 *  - 真实髋关节绕轴旋转 + 真实膝关节屈膝弯腿 + 脚踝离地抬步
 *  - 真实肩关节反相摆臂 + 肘关节柔和弯曲 + 腰胯自然微扭 + 裙摆飘逸轻摆
 *  - 同步生成每帧平滑法线增量（morphAttributes.normal），行走时绸缎衣褶光影自然流动！
 */
export function bakeProceduralHumanWalkMorphs(baseGeo, {
  numFrames = 6,
  guardHeldPole = true,
  isChild = false,
  includeNormals = false,
} = {}) {
  const geo = baseGeo.clone();
  const posAttr = geo.attributes.position;
  const normAttr = geo.attributes.normal;
  const vCount = posAttr.count;
  const sc = isChild ? 0.74 : 1.0;

  const hipY = 0.84 * sc;
  const kneeY = 0.44 * sc;
  const shoulderY = 1.30 * sc;
  const elbowY = 1.04 * sc;
  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const morphPositions = [];
  const morphNormals = [];

  for (let f = 0; f < numFrames; f++) {
    const ph = (f / numFrames) * Math.PI * 2;
    const posDelta = new Float32Array(vCount * 3);
    const normDelta = new Float32Array(vCount * 3);

    const bob = Math.abs(Math.sin(ph)) * 0.028 * sc;
    const torsoTwist = Math.sin(ph) * 0.075;
    const cosTw = Math.cos(torsoTwist);
    const sinTw = Math.sin(torsoTwist);

    for (let i = 0; i < vCount; i++) {
      const ox = posAttr.getX(i);
      const oy = posAttr.getY(i);
      const oz = posAttr.getZ(i);
      const nx = normAttr ? normAttr.getX(i) : 0;
      const ny = normAttr ? normAttr.getY(i) : 1;
      const nz = normAttr ? normAttr.getZ(i) : 0;

      // 保持手持长枪/纸伞/仪仗杆稳定不扭曲
      const isHeldPole = guardHeldPole && ox > 0.215 * sc && oy > 0.45 * sc && oz > 0.08 * sc;
      if (isHeldPole) {
        posDelta[i * 3 + 1] = bob * 0.55;
        continue;
      }

      let px = ox;
      let py = oy + bob;
      let pz = oz;
      let rnx = nx, rny = ny, rnz = nz;

      // 1) 下肢与裙摆：真实髋关节 + 膝关节双段屈伸（绝非平行四边形斜切！）
      if (oy < hipY + 0.04 * sc) {
        const legMask = 1.0 - smoothstep(hipY - 0.06 * sc, hipY + 0.04 * sc, oy);
        const sideBlend = smoothstep(-0.03 * sc, 0.03 * sc, ox) * 2.0 - 1.0; // -1 左腿, +1 右腿
        const legWeight = Math.min(1, Math.abs(sideBlend) * 1.15);
        const legPhase = ph + (sideBlend >= 0 ? 0 : Math.PI);

        // 髋关节前后摆角（+Z 前迈为正，绕 X 轴旋转）
        const hipAng = Math.sin(legPhase) * 0.42 * legMask * legWeight;
        const cosH = Math.cos(hipAng), sinH = Math.sin(hipAng);
        const dyH = oy - hipY;
        const dzH = oz;
        let ry1 = hipY + dyH * cosH + dzH * sinH;
        let rz1 = -dyH * sinH + dzH * cosH;

        // 膝关节摆动期屈膝（小腿向后自然折叠并明确抬脚离地！）
        const kneeMask = (1.0 - smoothstep(kneeY - 0.06 * sc, kneeY + 0.08 * sc, oy)) * legWeight;
        const lift = Math.max(0, Math.cos(legPhase - 0.28));
        const kneeAng = -lift * 0.62 * kneeMask;
        const kdy = kneeY - hipY;
        const rKneeY = hipY + kdy * cosH;
        const rKneeZ = -kdy * sinH;
        const cosK = Math.cos(kneeAng), sinK = Math.sin(kneeAng);
        const sdy = ry1 - rKneeY;
        const sdz = rz1 - rKneeZ;
        const ry2 = rKneeY + sdy * cosK + sdz * sinK;
        const rz2 = rKneeZ - sdy * sinK + sdz * cosK;

        const footLift = lift * 0.042 * sc * (1.0 - smoothstep(0.05 * sc, 0.22 * sc, oy)) * legWeight;
        py = ry2 + bob + footLift;
        pz = rz2;

        // 同步旋转法线，让行走时腿/裙光影自然流转
        const totAng = hipAng + kneeAng;
        const ct = Math.cos(totAng), st = Math.sin(totAng);
        rny = ny * ct + nz * st;
        rnz = -ny * st + nz * ct;
      } else if (oy < shoulderY + 0.06 * sc) {
        // 2) 上身躯干微扭 + 双臂真实肩肘反相摆动！
        const armXMask = smoothstep(0.115 * sc, 0.165 * sc, Math.abs(ox));
        const armYMask = smoothstep(0.84 * sc, 0.94 * sc, oy) * (1.0 - smoothstep(1.26 * sc, 1.36 * sc, oy));
        const armMask = armXMask * armYMask;

        if (armMask > 0.01) {
          const armSide = ox >= 0 ? 1 : -1;
          const armPhase = ph + (armSide >= 0 ? Math.PI : 0);
          const shAng = Math.sin(armPhase) * 0.36 * armMask;
          const cosA = Math.cos(shAng), sinA = Math.sin(shAng);
          const dyS = oy - shoulderY;
          let ay1 = shoulderY + dyS * cosA + oz * sinA;
          let az1 = -dyS * sinA + oz * cosA;
          // 肘关节前摆微屈
          const elbMask = (1.0 - smoothstep(elbowY - 0.04 * sc, elbowY + 0.06 * sc, oy)) * armMask;
          const elbAng = Math.max(0, Math.sin(armPhase) + 0.35) * 0.34 * elbMask;
          const cosE = Math.cos(elbAng), sinE = Math.sin(elbAng);
          const rElbY = shoulderY + (elbowY - shoulderY) * cosA;
          const rElbZ = -(elbowY - shoulderY) * sinA;
          const edy = ay1 - rElbY, edz = az1 - rElbZ;
          py = rElbY + edy * cosE + edz * sinE + bob;
          pz = rElbZ - edy * sinE + edz * cosE;
          const ta = shAng + elbAng;
          const ct = Math.cos(ta), st = Math.sin(ta);
          rny = ny * ct + nz * st;
          rnz = -ny * st + nz * ct;
        } else {
          // 胸腰自然随步微旋
          const twW = smoothstep(hipY, shoulderY, oy);
          const c = THREE.MathUtils.lerp(1, cosTw, twW);
          const s = THREE.MathUtils.lerp(0, sinTw, twW);
          px = ox * c + oz * s;
          pz = -ox * s + oz * c;
          rnx = nx * c + nz * s;
          rnz = -nx * s + nz * c;
        }
      } else {
        // 头部与发冠轻微步态呼吸律动
        px = ox + Math.sin(ph * 0.5) * 0.012 * sc;
      }

      posDelta[i * 3] = px - ox;
      posDelta[i * 3 + 1] = py - oy;
      posDelta[i * 3 + 2] = pz - oz;
      normDelta[i * 3] = rnx - nx;
      normDelta[i * 3 + 1] = rny - ny;
      normDelta[i * 3 + 2] = rnz - nz;
    }

    morphPositions.push(new THREE.Float32BufferAttribute(posDelta, 3));
    if (includeNormals) morphNormals.push(new THREE.Float32BufferAttribute(normDelta, 3));
  }

  geo.morphAttributes.position = morphPositions;
  if (includeNormals && morphNormals.length === morphPositions.length) {
    geo.morphAttributes.normal = morphNormals;
  }
  geo.morphTargetsRelative = true;
  return geo;
}

/**
 * WebGPU 原生零 GC InstancedMesh Morph 驱动器（参考 webgl_instancing_morph.html，速度提升 20×！）
 * - 首次创建即初始化 instancedMesh.morphTexture（确保 WebGPU 首帧编译正确 WGSL 管线，零抖动！）
 * - setPhase(slotIndex, u01, amp) O(1) 直写双相邻关键帧平滑插值权重，零对象分配！
 */
export function createInstancedMorphDriver(instancedMesh) {
  if(instancedMesh.walkCycle)return walkDriver(instancedMesh);
  const morphPos = instancedMesh.geometry?.morphAttributes?.position;
  const frameCount = morphPos ? morphPos.length : 0;
  if (frameCount === 0) return null;

  // 触发 Three.js 初始化标准 float32 morphTexture（宽 = frameCount + 1, 高 = instanceMatrix.count）
  // 临时恢复 count = instanceMatrix.count，避免调用方预先将 count 置 0 时 Three.js 分配 0 字节纹理导致 offset is out of bounds！
  const maxInst = Math.max(1, instancedMesh.instanceMatrix.count);
  const origCount = instancedMesh.count;
  if (instancedMesh.count < maxInst) instancedMesh.count = maxInst;
  const dummy = { morphTargetInfluences: new Array(frameCount).fill(0) };
  instancedMesh.setMorphAt(0, dummy);
  instancedMesh.count = origCount;
  const morphTex = instancedMesh.morphTexture;
  const data = morphTex.image.data;
  const stride = frameCount + 1;
  const isRelative = instancedMesh.geometry.morphTargetsRelative !== false;

  // 默认全部槽位填为静息态（morphBase = 1.0, weights = 0）
  for (let i = 0; i < maxInst; i++) {
    const base = i * stride;
    data[base] = 1.0;
    for (let k = 1; k < stride; k++) data[base + k] = 0.0;
  }
  morphTex.needsUpdate = true;

  let dirty = false;

  const setPhase = (slotIndex, phase01, amp = 1.0) => {
    if (slotIndex < 0 || slotIndex >= maxInst) return;
    const base = slotIndex * stride;
    for (let k = 1; k < stride; k++) data[base + k] = 0.0;
    if (amp <= 0.002) {
      data[base] = 1.0;
      dirty = true;
      return;
    }
    const u = ((phase01 % 1) + 1) % 1;
    const scaled = u * frameCount;
    const f0 = Math.floor(scaled) % frameCount;
    const f1 = (f0 + 1) % frameCount;
    const w1 = (scaled - Math.floor(scaled)) * amp;
    const w0 = (1.0 - (scaled - Math.floor(scaled))) * amp;
    data[base] = isRelative ? 1.0 : Math.max(0.0, 1.0 - w0 - w1);
    data[base + 1 + f0] = w0;
    if (f1 !== f0) data[base + 1 + f1] = w1;
    else data[base + 1 + f0] = w0 + w1;
    dirty = true;
  };

  const commit = () => {
    if (!dirty) return;
    morphTex.needsUpdate = true;
    dirty = false;
  };

  return { frameCount, setPhase, commit, morphTexture: morphTex };
}

/**
 * 创建原生 WebGPU Morph InstancedMesh 专用 PBR 材质（支持丝绸/皮毛凹凸贴图 + 宋代选择性衣袍染色 + GPU Morph Targets！）
 */
export function createMorphInstancedPBRMaterial({
  clothTint = false,
  textureMap = null,
  normalMap = null,
  normalScale = 0.65,
  bumpMap = null,
  roughnessMap = null,
  bumpScale = 0.020,
  roughness = 0.64,
  metalness = 0.05,
  vertexColors = true,
  doubleSide = false,
} = {}) {
  const opts = {
    color: 0xffffff,
    map: textureMap || null,
    vertexColors: vertexColors && !textureMap,
    roughness,
    metalness,
    roughnessMap,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    postDiffuseColorNode: clothTint ? makeClothMaskDiffuseResolver([0.75, 0.42, 0.32]) : null,
  };
  if (normalMap) {
    opts.normalMap = normalMap;
    opts.normalScale = new THREE.Vector2(normalScale, normalScale);
  } else if (bumpMap) {
    opts.bumpMap = bumpMap;
    opts.bumpScale = bumpScale;
  }
  const mat = new SongStandardNodeMaterial(opts);
  const hasNrm = Boolean(normalMap);
  const hasBump = !hasNrm && Boolean(bumpMap);
  const morphSig = `${textureMap ? 1 : 0}${hasNrm ? 1 : 0}${hasBump ? 1 : 0}${roughnessMap ? 1 : 0}${clothTint ? 1 : 0}${(vertexColors && !textureMap) ? 1 : 0}${doubleSide ? 1 : 0}`;
  mat.customProgramCacheKey = () => `song-morph-pbr-${morphSig}`;
  return mat;
}

// Pool bindings are refreshed before the renderer traverses the scene.
// A hidden slot may contain dozens of animated bones. Its first visible
// frame propagates the new root transform through the entire skeleton.
class RigSlot extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}

/**
 * 近景真骨骼 SkinnedMesh LOD 池（参考 webgl_loader_fbx.html！）：
 * 自动将距离相机最近的一圈动物/NPC 替换为真实骨骼驱动的 SkinnedMesh + AnimationMixer，
 * 返回被近景接管的条目索引集合，使远景 InstancedMesh 跳过对应槽位实现零重叠无缝切换！
 */
export function createNearSkinnedLODPool({
  parent,
  sourceScene,
  clip,
  runClip = null,
  maxSlots = 10,
  baseScale = 1.0,
  yOffset = 0,
  rotY = 0,
  maxDist = 38,
  name = 'near-skinned-lod-pool',
}) {
  const poolGroup = new THREE.Group();
  poolGroup.name = name;
  let poolAttached = false;

  const slots = [];
  for (let i = 0; i < maxSlots; i++) {
    const clone = SkeletonUtils.clone(sourceScene);
    const slotMats = [];
    clone.traverse(o => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
        o.frustumCulled = false;
        if (o.material) {
          o.material = o.material.clone();
          if (o.material.map) o.material.map.colorSpace = THREE.SRGBColorSpace;
          o.material.roughness = Math.min(0.84, o.material.roughness ?? 0.72);
          const sm = o.material;
          const skSig = `creature-skinned-pbr-${sm.map ? 1 : 0}${sm.normalMap ? 1 : 0}${sm.roughnessMap ? 1 : 0}${sm.metalnessMap ? 1 : 0}${sm.side ?? 0}`;
          sm.customProgramCacheKey = () => skSig;
          slotMats.push(o.material);
        }
      }
    });
    const holder = new RigSlot();
    holder.visible = false;
    clone.scale.setScalar(baseScale);
    clone.position.y = yOffset;
    clone.rotation.y = rotY;
    holder.add(clone);
    poolGroup.add(holder);

    const mixer = new THREE.AnimationMixer(clone);
    const act = clip ? mixer.clipAction(clip) : null;
    const runAct = (runClip && runClip !== clip) ? mixer.clipAction(runClip) : null;
    if (act) {
      act.play();
      act.setEffectiveWeight(1);
      act.time = (i / Math.max(1, maxSlots)) * (clip.duration || 1.0);
    }
    if (runAct) {
      runAct.play();
      runAct.setEffectiveWeight(0);
      runAct.time = (i / Math.max(1, maxSlots)) * (runClip.duration || 1.0);
    }
    slots.push({ holder, mixer, act, runAct, runWeight: 0, slotMats, lastTint: 0xffffff, entryIdx: -1 });
  }

  precompileObjectAsync(poolGroup).then(() => {
    if (!poolAttached) {
      poolAttached = true;
      parent.add(poolGroup);
    }
  });

  const occupiedIndices = new Set();
  const candBuf = [];

  const update = (dt, entries, camPos, getPoseFn) => {
    occupiedIndices.clear();
    if (!poolAttached) return occupiedIndices;
    if (!camPos || !entries || !entries.length) {
      for (let s = 0; s < slots.length; s++) slots[s].holder.visible = false;
      return occupiedIndices;
    }
    const maxR2 = maxDist * maxDist;
    candBuf.length = 0;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const pose = getPoseFn(e, i);
      if (!pose) continue;
      const dx = pose.x - camPos.x;
      const dz = pose.z - camPos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 <= maxR2) {
        candBuf.push({ i, d2, pose });
      }
    }
    if (candBuf.length > maxSlots) {
      candBuf.sort((a, b) => a.d2 - b.d2);
      candBuf.length = maxSlots;
    }
    const blendAlpha = dt > 0 ? (1 - Math.exp(-dt * 8.5)) : 1;
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s];
      if (s < candBuf.length) {
        const { i, pose } = candBuf[s];
        occupiedIndices.add(i);
        slot.holder.visible = true;
        slot.holder.position.set(pose.x, pose.y, pose.z);
        slot.holder.rotation.set(0, pose.yaw, 0);
        slot.holder.scale.setScalar(pose.scale ?? 1.0);
        const wantTint = pose.tint ?? 0xffffff;
        if (slot.lastTint !== wantTint) {
          slot.lastTint = wantTint;
          for (let m = 0; m < slot.slotMats.length; m++) {
            if (slot.slotMats[m].color) slot.slotMats[m].color.setHex(wantTint);
          }
        }
        const spd = pose.animSpeed ?? 1.0;
        const wantRun = Boolean(slot.runAct && pose.useRun && spd > 0.05);
        if (slot.runAct) {
          slot.runWeight = THREE.MathUtils.lerp(slot.runWeight, wantRun ? 1 : 0, blendAlpha);
          slot.runAct.setEffectiveWeight(slot.runWeight);
          if (slot.act) slot.act.setEffectiveWeight(1 - slot.runWeight);
          slot.runAct.timeScale = pose.runSpeed ?? spd;
        }
        if (slot.act) slot.act.timeScale = spd;
        slot.mixer.update(dt);
      } else {
        slot.holder.visible = false;
      }
    }
    return occupiedIndices;
  };

  return { group: poolGroup, update, occupiedIndices };
}

/**
 * 浏览器端异步加载开源 / 自定义写实生物 GLB & FBX 资产包（Node 测试环境自动跳过，零报错！）
 */
let cachedPackPromise = null;

export function loadRealCreatureAssetPack(manifestUrl = './assets/creatures/manifest.json') {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }
  if (cachedPackPromise) return cachedPackPromise;

  const gltfLoader = createSongGLTFLoader();
  const fbxLoader = new FBXLoader();

  const loadModelFile = (url) => new Promise((resolve, reject) => {
    const isFbx = /\.fbx(\?|$)/i.test(url);
    if (isFbx) {
      fbxLoader.load(url, fbx => resolve({ scene: fbx, animations: fbx.animations || [] }), undefined, reject);
    } else {
      gltfLoader.load(url, gltf => resolve(gltf), undefined, reject);
    }
  });

  cachedPackPromise = waitForAsyncBootGate()
    .then(() => fetch(manifestUrl))
    .then(res => (res.ok ? res.json() : null))
    .then(async manifest => {
      if (!manifest?.creatures) return null;
      const result = {};
      const entries = Object.entries(manifest.creatures);
      // 逐只流式加载并以帧级宏任务让出主线程；降采样 512px 并释放临时 LOD1 资源，彻底根除突刺与显存膨胀！
      for (const [key, cfg] of entries) {
        try {
          await yieldMacro();
          const loaded = await loadModelFile(cfg.url);
          await downscaleMaterialTextures(loaded.scene, { beforeResize: waitForCrowdStream, mapMax: 512, normMax: 512, ormMax: 256 });
          let primaryMesh = null;
          let skinnedMesh = null;
          loaded.scene.traverse(o => {
            if (o.isSkinnedMesh && !skinnedMesh) skinnedMesh = o;
            if (o.isMesh && !primaryMesh) primaryMesh = o;
          });

          if (cfg.kind === 'skinned' && skinnedMesh) {
            const clip = loaded.animations?.find(a => a.name === cfg.clipName) || loaded.animations?.[0] || null;
            const runClip = loaded.animations?.find(a => a.name === cfg.runClipName) || clip;
            if (clip) {
              let bakeScene = loaded.scene;
              let bakeMesh = skinnedMesh;
              let bakeClip = clip;
              let lod1Loaded = null;
              const distant = await streamCrowdPose(cfg, true);
              if (!distant && cfg.lod1Url) {
                try {
                  await yieldMacro();
                  lod1Loaded = await loadModelFile(cfg.lod1Url);
                  let lod1Skinned = null;
                  lod1Loaded.scene.traverse(o => {
                    if (o.isSkinnedMesh && !lod1Skinned) lod1Skinned = o;
                  });
                  if (lod1Skinned) {
                    bakeScene = lod1Loaded.scene;
                    bakeMesh = lod1Skinned;
                    bakeClip = lod1Loaded.animations?.find(a => a.name === cfg.clipName) || lod1Loaded.animations?.[0] || clip;
                  }
                } catch {
                  // LOD1 缺失时静默回退至 LOD0
                }
              }
              await yieldMacro();
              const baked = distant ?? bakeCrowdPose(bakeScene,bakeMesh,bakeClip,cfg,null,true);
              // One 2048-wide morph layout for both dog and wolf. Padding
              // leaves their indices, bounds and the animated faces intact.
              if(baked?.geometry)padIndexedMorphGeometry(baked.geometry,2048);
              const srcMap = skinnedMesh.material?.map || null;
              const srcNormalMap = skinnedMesh.material?.normalMap || null;
              const srcRoughnessMap = skinnedMesh.material?.roughnessMap || null;
              if (srcMap) srcMap.colorSpace = THREE.SRGBColorSpace;
              if (lod1Loaded?.scene) {
                lod1Loaded.scene.traverse(o => {
                  if (o.isMesh) {
                    o.geometry?.dispose?.();
                    const ms = Array.isArray(o.material) ? o.material : [o.material];
                    for (const m of ms) {
                      if (!m) continue;
                      m.map?.dispose?.();
                      m.normalMap?.dispose?.();
                      m.roughnessMap?.dispose?.();
                      m.metalnessMap?.dispose?.();
                      m.aoMap?.dispose?.();
                      m.dispose?.();
                    }
                  }
                });
              }
              result[key] = {
                kind: 'skinned',
                geometry: baked.geometry,
                textureMap: srcMap,
                normalMap: srcNormalMap,
                roughnessMap: srcRoughnessMap,
                sourceScene: loaded.scene,
                clip,
                runClip,
                baseScale: baked.scale,
                yOffset: baked.offset.y,
                rotY: cfg.rotY ?? 0,
                nearLODSlots: cfg.nearLODSlots ?? 4,
                nearLODDist: cfg.nearLODDist ?? 28,
              };
            }
          } else if (primaryMesh?.geometry) {
            await yieldMacro();
            const normGeo = normalizeMorphGLBGeometry(primaryMesh.geometry, {
              targetHeight: cfg.targetHeight ?? null,
              targetSpan: cfg.targetSpan ?? null,
              rotY: cfg.rotY ?? 0,
              alignMinYToZero: cfg.alignMinYToZero !== false,
              smoothNormals: cfg.smoothNormals !== false,
              coatNormalize: Boolean(cfg.coatNormalize),
              palette: cfg.palette ?? null,
              synthesizeStandingBase: cfg.synthesizeStandingBase ?? (key === 'horse'),
            });
            const rawV = normGeo?.attributes?.position?.count || 0;
            if (normGeo?.index && rawV > 0 && rawV <= 1024) {
              padIndexedMorphGeometry(normGeo, rawV <= 512 ? 512 : 1024);
            }
            const srcMap = primaryMesh.material?.map || null;
            if (srcMap) srcMap.colorSpace = THREE.SRGBColorSpace;
            result[key] = {
              kind: 'morph',
              geometry: normGeo,
              textureMap: srcMap,
              duration: loaded.animations?.[0]?.duration ?? 1.3,
              frameCount: normGeo.morphAttributes.position?.length ?? 0,
            };
            // 从写实四蹄着地 Horse.glb 自动派生「宋代长耳驮驴」写实 Morph 资产（拉长竖耳 + 紧凑驴身，静止时四蹄着地！）
            if (key === 'horse' && normGeo.attributes?.position) {
              const donkeyGeo = normGeo.clone();
              const dPos = donkeyGeo.attributes.position;
              const dCol = donkeyGeo.attributes.color;
              for (let i = 0; i < dPos.count; i++) {
                let x = dPos.getX(i);
                let y = dPos.getY(i);
                let z = dPos.getZ(i);
                // 驴耳位于头顶后沿 (y > 1.50, z ∈ [0.76, 1.12])：自然拉长竖起呈典型毛驴长耳！
                if (y > 1.48 && z > 0.72 && z < 1.14) {
                  const earT = THREE.MathUtils.smoothstep(y, 1.48, 1.66);
                  y += earT * 0.14;
                  x += Math.sign(x) * earT * 0.032;
                  z -= earT * 0.025;
                }
                // 驴体比例略短粗（宽 1.03, 高 0.74, 长 0.74）
                dPos.setXYZ(i, x * 0.80, y * 0.74, z * 0.74);
                // 标志性青灰毛驴浅吻部 + 浅灰腹背（提升近景辨识度）
                if (dCol) {
                  if (z > 1.16 && y > 1.15 && y < 1.52) {
                    dCol.setXYZ(i, 0.94, 0.92, 0.87);
                  } else if (y < 0.78 && Math.abs(z) < 0.55) {
                    dCol.setXYZ(i, Math.min(1, dCol.getX(i) * 1.15), Math.min(1, dCol.getY(i) * 1.15), Math.min(1, dCol.getZ(i) * 1.13));
                  }
                }
              }
              dPos.needsUpdate = true;
              if (dCol) dCol.needsUpdate = true;
              // 同步缩放全部 15 个 Morph 增量（让小毛驴行走时步态紧凑自然）
              if (donkeyGeo.morphAttributes?.position) {
                donkeyGeo.morphAttributes.position = donkeyGeo.morphAttributes.position.map(attr => {
                  const arr = new Float32Array(attr.array.length);
                  for (let i = 0; i < attr.count; i++) {
                    arr[i * 3] = attr.getX(i) * 0.80;
                    arr[i * 3 + 1] = attr.getY(i) * 0.74;
                    arr[i * 3 + 2] = attr.getZ(i) * 0.74;
                  }
                  return new THREE.Float32BufferAttribute(arr, 3);
                });
              }
              result.donkey = {
                kind: 'morph',
                geometry: donkeyGeo,
                textureMap: srcMap,
                duration: loaded.animations?.[0]?.duration ?? 1.3,
                frameCount: donkeyGeo.morphAttributes.position?.length ?? 0,
              };
            }
          }
        } catch (err) {
          console.warn(`[creature-pipeline] 加载 ${key} (${cfg.url}) 失败，自动保持程序化回退:`, err?.message || err);
        }
      }
      return Object.keys(result).length ? result : null;
    })
    .catch(() => null);

  return cachedPackPromise;
}

/**
 * 为 Blender 5.2 导出的北宋骨骼人物（1024×1024 四象限 PBR Atlas）构建原生 WebGPU TSL 材质：
 * - 精准适配 glTF V 翻转规则：
 *     Q1 (uv.x >= 0.5 && uv.y >= 0.5) = 外袍丝绸 -> 选择性按市民衣色染色（保留暗花织纹与褶皱光影！）
 *     Q0 (uv.x <  0.5 && uv.y >= 0.5) = MakeHuman 写实人肤与五指手 -> 100% 保持原肤色并叠加温润日光暖透！
 *     Q2/Q3 (uv.y < 0.5)              = 3D 亮泽眼珠 / 乌发 / 铁甲 / 鎏金 / 素白中单领 / 乌靴 -> 100% 原生 PBR 不受染色干扰！
 */
export function createSongHumanPBRMaterial(srcMat, {
  isInstancedMorph = false,
  isStaticInstanced = false,
  clothTintColor = 0xffffff,
  tintStrength = 0.85,
  secondaryTintColor = 0xffffff,
  secondaryStrength = 0.0,
  skinShift = [1.0, 1.0, 1.0],
  hairAgeGray = 0.0,
  archetypeKey = '',
} = {}) {
  void archetypeKey;
  const srcMap = srcMat?.map || null;
  if (srcMap) {
    srcMap.colorSpace = THREE.SRGBColorSpace;
    srcMap.wrapS = THREE.RepeatWrapping;
    srcMap.wrapT = THREE.RepeatWrapping;
    srcMap.minFilter = THREE.LinearMipmapLinearFilter;
    srcMap.magFilter = THREE.LinearFilter;
  }
  // 25 套人物全场景严格共享 3 条 WGSL 管线（'song-human-p2-skin' 骨骼 + 'song-human-p2-inst' 实例化 Morph + 'song-human-p2-static-inst' 跨鞍骑手），
  // 彻底根除原先按 srcMap.id 拆出 25×3=75 条独立 WGSL 管线导致的数十秒编译卡死！
  const useInstColor = isInstancedMorph || isStaticInstanced;
  const cacheKey = isInstancedMorph ? 'song-human-p2-inst' : (isStaticInstanced ? 'song-human-p2-static-inst' : 'song-human-p2-skin');

  // 中远景 Morph 人群 (>24m) 免绑法线/粗糙度/金属度贴图（省下 25×2×5.3MB = 266MB 显存与 2× 片段采样带宽！），
  // 近景 <=24m 真骨骼 SkinnedMesh 与跨鞍静态骑手依然保留全套高清 PBR 法线与粗糙度贴图！
  const useDetailMaps = !isInstancedMorph;
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    map: srcMap,
    normalMap: useDetailMaps ? (srcMat?.normalMap || null) : null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: useDetailMaps ? (srcMat?.roughnessMap || null) : null,
    metalnessMap: useDetailMaps ? (srcMat?.metalnessMap || null) : null,
    roughness: (useDetailMaps && srcMat?.roughnessMap) ? 1.0 : 0.72,
    metalness: (useDetailMaps && srcMat?.metalnessMap) ? 1.0 : 0.04,
    vertexColors: true,
  });
  mat._clothTintColor = new THREE.Color(clothTintColor);
  mat._tintStrength = tintStrength;
  mat._secondaryTintColor = new THREE.Color(secondaryTintColor);
  mat._secondaryStrength = secondaryStrength;
  mat._skinToneShift = new THREE.Vector3(skinShift[0], skinShift[1], skinShift[2]);
  mat._hairAgeGray = hairAgeGray;
  mat.customProgramCacheKey = () => cacheKey;

  if (srcMap) {
    const refClothTint = materialReference('_clothTintColor', 'color');
    const refTintStrength = materialReference('_tintStrength', 'float');
    const refSecTint = materialReference('_secondaryTintColor', 'color');
    const refSecStrength = materialReference('_secondaryStrength', 'float');
    const refSkinShift = materialReference('_skinToneShift', 'vec3');
    const refHairGray = materialReference('_hairAgeGray', 'float');

    mat.postDiffuseColorNode = (builder) => {
      const uvc = uv();
      const geU = step(0.5, uvc.x);
      const geV = step(0.5, uvc.y);
      const robeMask = geU.mul(geV);                   // Q1: Primary Song garment
      const headMask = float(1.0).sub(geU).mul(geV);   // Q0: Head, face & hair
      const bodyMask = float(1.0).sub(geV);            // Q2+Q3: Secondary garments, trousers, hands, shoes, armor

      // super.setupDiffuseColor 已通过动态绑定 uniform 采样 material.map 并乘入 vertexColor * instanceColor；
      // 仅对 instanceColor 做安全反除即可无损还原原贴图色，同时 25 套角色 100% 共享同一条 WGSL 管线！
      const hasInstCol = Boolean(useInstColor && builder.object?.instanceColor);
      const safeInstCol = max(instanceColor.rgb, vec3(0.002));
      const baseRgb = hasInstCol ? diffuseColor.rgb.div(safeInstCol) : diffuseColor.rgb;
      const targetTint = hasInstCol ? instanceColor.rgb : refClothTint;
      const lum = dot(baseRgb, vec3(0.299, 0.587, 0.114));

      // 1) Q1 主衣袍宋代色谱染色（保留全部雕刻衣褶明暗层次）
      const robeColored = mix(baseRgb, targetTint.mul(clamp(lum.mul(1.26), 0.32, 1.34)), refTintStrength);

      // 2) Q0 面部与毛发年龄参数微调：
      //    - 严格锁定在冠帽线以下 (uvc.y > 0.73) 且彻底避开整个正面脸框 (u ∈ [0.11..0.39])，
      //      仅对两侧鬓发、耳后与后脑乌发施加霜白老化，100% 杜绝眼眶/鼻梁/眉眼发白及黑漆冠帽泛灰！
      //    - 肤色区 (lum >= 0.24) 按 refSkinShift 微调冷暖白皙/健康小麦日晒肤色！
      const isDarkHair = float(1.0).sub(smoothstep(0.16, 0.26, lum));
      const belowHatBrim = smoothstep(0.72, 0.76, uvc.y);
      const inFrontFaceU = smoothstep(0.105, 0.135, uvc.x).mul(float(1.0).sub(smoothstep(0.365, 0.395, uvc.x)));
      const hairAgeMask = isDarkHair.mul(belowHatBrim).mul(float(1.0).sub(inFrontFaceU));
      const silverHair = vec3(0.74, 0.72, 0.69).mul(clamp(lum.mul(2.8).add(0.45), 0.45, 1.05));
      const skinToned = baseRgb.mul(vec3(1.04, 1.01, 0.98)).mul(refSkinShift);
      const headFinal = mix(skinToned, mix(baseRgb, silverHair, refHairGray), hairAgeMask);

      // 3) Q2+Q3 次要服饰副色微调（仅作用于非暗靴、非皮肤、非右边缘甲胄/鞋履区 u < 0.85！）
      const notStrip = float(1.0).sub(step(0.845, uvc.x));
      const notDark = smoothstep(0.14, 0.24, lum);
      const skinWarmth = baseRgb.r.sub(baseRgb.b);
      const notHandSkin = float(1.0).sub(smoothstep(0.08, 0.18, skinWarmth).mul(smoothstep(0.42, 0.56, baseRgb.r)));
      const secClothMask = bodyMask.mul(notStrip).mul(notDark).mul(notHandSkin);
      const secColored = mix(baseRgb, refSecTint.mul(clamp(lum.mul(1.22), 0.28, 1.26)), refSecStrength.mul(secClothMask));

      return mix(mix(secColored, headFinal, headMask), robeColored, robeMask);
    };
  }

  mat.userData.uClothTint = { value: mat._clothTintColor };
  mat.userData.uTintStrength = {
    get value() { return mat._tintStrength; },
    set value(v) { mat._tintStrength = v; },
  };
  mat.userData.uSecondaryTint = { value: mat._secondaryTintColor };
  mat.userData.uSecondaryStrength = {
    get value() { return mat._secondaryStrength; },
    set value(v) { mat._secondaryStrength = v; },
  };
  mat.userData.uSkinToneShift = { value: mat._skinToneShift };
  mat.userData.uHairAgeGray = {
    get value() { return mat._hairAgeGray; },
    set value(v) { mat._hairAgeGray = v; },
  };
  return mat;
}

/**
 * 从已加载的 Blender 5.2 骨骼北宋人物资产（song-guard / song-patrol / song-official / song-scholar / song-merchant 等）
 * 通过真实骨架直接摆出「端坐跨鞍、双腿夹镫、双臂执缰」骑乘姿态并烘焙为静态高精 BufferGeometry：
 * - 使用世界轴增量旋转（无关骨骼 Roll 惯例），双腿自然外跨避开马腹、膝盖屈曲落镫、双肘前抬执缰
 * - 长袍下摆自动沿马腹外缘垂落分离（零穿马胸肋！），坐姿稳贴马鞍（saddleY = 1.32m, saddleZ = 0.04m）
 * - 100% 复用 createSongHumanPBRMaterial + 1K PBR 贴图，零额外 GLB 下载，彻底消灭木偶骑手！
 */
const seatedRiderGeoCache = new WeakMap();
export function buildSeatedRiderGeometryFromHuman(humanEntry, {
  saddleY = 1.42,
  saddleZ = 0.02,
  scale = 0.85,
} = {}) {
  if (!humanEntry?.sourceScene) return null;
  const cached = seatedRiderGeoCache.get(humanEntry);
  if (cached) return cached;

  const clone = SkeletonUtils.clone(humanEntry.sourceScene);
  let skinned = null;
  const normBoneName = n => String(n || '').toLowerCase().replace(/[._\-\s]/g, '');
  const boneByName = new Map();
  clone.traverse(o => {
    if (o.isSkinnedMesh && !skinned) skinned = o;
    if (o.isBone) boneByName.set(normBoneName(o.name), o);
  });
  if (!skinned?.geometry?.attributes?.position) return null;

  clone.updateMatrixWorld(true);
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _curDir = new THREE.Vector3();
  const _tgtDir = new THREE.Vector3();
  const _wQ = new THREE.Quaternion();
  const _pQ = new THREE.Quaternion();
  const _pQInv = new THREE.Quaternion();
  const _dQ = new THREE.Quaternion();
  const _axisX = new THREE.Vector3(1, 0, 0);

  // 直接用起止关节点实时世界向量对齐目标方向（setFromUnitVectors），100% 无视任何骨骼局部轴/Roll 惯例！
  const aimBoneToWorldDir = (boneName, childName, tx, ty, tz) => {
    const bone = boneByName.get(normBoneName(boneName));
    const child = boneByName.get(normBoneName(childName));
    if (!bone || !child || !bone.parent) return;
    clone.updateMatrixWorld(true);
    bone.getWorldPosition(_pA);
    child.getWorldPosition(_pB);
    _curDir.subVectors(_pB, _pA);
    if (_curDir.lengthSq() < 1e-6) return;
    _curDir.normalize();
    _tgtDir.set(tx, ty, tz).normalize();
    _wQ.setFromUnitVectors(_curDir, _tgtDir);
    bone.parent.getWorldQuaternion(_pQ);
    _pQInv.copy(_pQ).invert();
    _dQ.copy(_pQInv).multiply(_wQ).multiply(_pQ);
    bone.quaternion.premultiply(_dQ);
    bone.updateMatrixWorld(true);
  };

  const tiltBoneWorldX = (boneName, radX) => {
    const bone = boneByName.get(normBoneName(boneName));
    if (!bone || !bone.parent) return;
    clone.updateMatrixWorld(true);
    _wQ.setFromAxisAngle(_axisX, radX);
    bone.parent.getWorldQuaternion(_pQ);
    _pQInv.copy(_pQ).invert();
    _dQ.copy(_pQInv).multiply(_wQ).multiply(_pQ);
    bone.quaternion.premultiply(_dQ);
    bone.updateMatrixWorld(true);
  };

  // 1) 上身自然微微前倾，稳健端坐马背
  tiltBoneWorldX('spine', 0.06);
  tiltBoneWorldX('chest', 0.04);
  tiltBoneWorldX('head', -0.05);

  // 2) 双腿外跨骑乘马背（左腿 +X 外跨前伸，右腿 -X 外跨前伸；小腿自然垂直微收落入两侧铁马镫！）
  aimBoneToWorldDir('thigh.l', 'calf.l',  0.62, -0.54,  0.57);
  aimBoneToWorldDir('thigh.r', 'calf.r', -0.62, -0.54,  0.57);
  aimBoneToWorldDir('calf.l',  'foot.l',  0.05, -0.96, -0.25);
  aimBoneToWorldDir('calf.r',  'foot.r', -0.05, -0.96, -0.25);

  // 3) 双臂自然垂肘前伸执缰（大臂略前垂，前臂水平前伸并向内微合，双手稳握鞍前双侧缰绳！）
  aimBoneToWorldDir('upperarm.l', 'forearm.l',  0.22, -0.82,  0.53);
  aimBoneToWorldDir('upperarm.r', 'forearm.r', -0.22, -0.82,  0.53);
  aimBoneToWorldDir('forearm.l',  'hand.l',    -0.32, -0.08,  0.94);
  aimBoneToWorldDir('forearm.r',  'hand.r',     0.32, -0.08,  0.94);

  clone.updateMatrixWorld(true);
  skinned.skeleton?.update();

  // 计算骨盆在当前骨骼世界空间中的精确高度，以此稳贴马鞍面！
  const pelvisBone = boneByName.get('pelvis');
  const pelvisWorld = new THREE.Vector3(0, 0.90, 0);
  if (pelvisBone) pelvisBone.getWorldPosition(pelvisWorld);
  const baseScale = (humanEntry.baseScale ?? 1.0) * scale;

  const srcGeo = skinned.geometry;
  const srcPos = srcGeo.attributes.position;
  const vCount = srcPos.count;
  const outPos = new Float32Array(vCount * 3);
  const v = new THREE.Vector3();
  const matW = skinned.matrixWorld;

  const pelvisSeatY = pelvisWorld.y * baseScale;
  const shiftY = saddleY - pelvisSeatY;
  const shiftZ = saddleZ - pelvisWorld.z * baseScale;

  for (let i = 0; i < vCount; i++) {
    skinned.getVertexAttribute('position',i,v).applyMatrix4(matW);
    let x = v.x * baseScale;
    let y = v.y * baseScale + shiftY;
    let z = v.z * baseScale + shiftZ;
    // 长袍/裙摆自然分披马腹与前鞍桥：侧翼平滑外扩包覆马肋，中轴前后摆轻托鞍桥之上（绝不撕裂中线三角面！）
    if (y < saddleY + 0.02 && y > saddleY - 0.82 && Math.abs(z - saddleZ) < 0.48) {
      const belowT = THREE.MathUtils.smoothstep(saddleY + 0.02 - y, 0.0, 0.24);
      const ax = Math.abs(x);
      // 仅对离开中轴 (|x| > 0.065) 的侧袍/大腿内侧做柔和外扩，中线点平滑过渡绝不左右撕裂
      const sideMask = THREE.MathUtils.smoothstep(ax, 0.045, 0.14);
      const minHalfW = 0.295 * belowT * sideMask;
      if (ax < minHalfW) {
        const sgn = x >= 0 ? 1 : -1;
        x = sgn * THREE.MathUtils.lerp(ax, minHalfW, 0.85);
      }
      // 中轴前后袍襟顺着鞍桥自然折起，避免中央下垂插入马脊
      const centerMask = 1.0 - sideMask;
      if (centerMask > 0.01 && y < saddleY - 0.03) {
        const targetY = THREE.MathUtils.lerp(y, saddleY - 0.03, centerMask * 0.92);
        const foldLift = targetY - y;
        y = targetY;
        z += (z >= saddleZ ? 1 : -1) * foldLift * 0.28 * centerMask;
      }
    }
    outPos[i * 3] = x;
    outPos[i * 3 + 1] = y;
    outPos[i * 3 + 2] = z;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  if (srcGeo.attributes.uv) {
    geo.setAttribute('uv', srcGeo.attributes.uv.clone());
  }
  const cols = new Float32Array(vCount * 3);
  cols.fill(1.0);
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  if (srcGeo.index) geo.setIndex(srcGeo.index.clone());
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  seatedRiderGeoCache.set(humanEntry, geo);
  return geo;
}

/**
 * 宋代人物近景真骨骼双剪辑（Walk <-> Idle 平滑权重交叉淡入淡出 + 单槽独立衣袍染色）LOD 池！
 * - 自动接管距离相机 <= maxDist 的最近百姓/官员/禁军/仕女，彻底消除近景「木偶感」
 * - 槽位亲和稳定分配（同一人物移动时不跳槽不重置步态），静止时丝滑切入自然呼吸与微转头 Idle 动作！
 */
export function createHumanNearSkinnedLODPool({
  parent,
  sourceScene,
  srcMaterial,
  walkClip,
  idleClip,
  maxSlots = 5,
  baseScale = 1.0,
  yOffset = 0,
  rotY = 0,
  maxDist = 36,
  tintStrength = 0.85,
  name = 'human-near-skinned-lod',
}) {
  const poolGroup = new THREE.Group();
  poolGroup.name = name;
  let poolAttached = false;

  const archTag = name.replace(/^.*?(song-[a-z-]+)$/, '$1');
  const slots = [];
  for (let i = 0; i < maxSlots; i++) {
    const clone = SkeletonUtils.clone(sourceScene);
    const slotMat = createSongHumanPBRMaterial(srcMaterial, {
      isInstancedMorph: false,
      clothTintColor: 0xffffff,
      tintStrength,
      archetypeKey: archTag,
    });
    const casters = [];
    clone.traverse(o => {
      if (o.isMesh) {
        if (o.isSkinnedMesh) {
          casters.push(o);
          o.layers.enable(30);
        }
        o.castShadow = false;
        o.receiveShadow = true;
        o.frustumCulled = false;
        o.material = slotMat;
      }
    });
    const holder = new RigSlot();
    holder.visible = false;
    clone.scale.setScalar(baseScale);
    clone.position.y = yOffset;
    clone.rotation.y = rotY;
    holder.add(clone);
    poolGroup.add(holder);

    const mixer = new THREE.AnimationMixer(clone);
    const walkAct = walkClip ? mixer.clipAction(walkClip) : null;
    const idleAct = idleClip ? mixer.clipAction(idleClip) : null;
    if (walkAct) {
      walkAct.play();
      walkAct.setEffectiveWeight(0);
    }
    if (idleAct) {
      idleAct.play();
      idleAct.setEffectiveWeight(1);
    }
    const paramKit = attachParametricRigKit(clone, archTag);
    slots.push({
      holder, casters,
      mixer, advance: captureClipPose(paramKit.bones),
      walkAct,
      idleAct,
      paramKit,
      uClothTint: slotMat.userData.uClothTint,
      uTintStrength: slotMat.userData.uTintStrength,
      uSecondaryTint: slotMat.userData.uSecondaryTint,
      uSecondaryStrength: slotMat.userData.uSecondaryStrength,
      uSkinToneShift: slotMat.userData.uSkinToneShift,
      uHairAgeGray: slotMat.userData.uHairAgeGray,
      boundRef: null,
      walkWeight: 0,
      lastTint: -1,
    });
  }

  // 离屏异步预编译 SkinnedMesh WebGPU 管线后再挂入场景，疾飞低掠靠近人群零同步冻屏！
  precompileObjectAsync(poolGroup).then(() => {
    if (!poolAttached) {
      poolAttached = true;
      parent.add(poolGroup);
    }
  });

  const occupiedRefs = new Set();
  const candBuf = [];
  const chosenSet = new Set();
  const refToSlot = new Map();

  const update = (dt, candidates, walkingShadows = false) => {
    occupiedRefs.clear();
    chosenSet.clear();
    if (!poolAttached) return occupiedRefs;
    if (!candidates || !candidates.length) {
      for (let s = 0; s < slots.length; s++) {
        slots[s].holder.visible = false;
        slots[s].boundRef = null;
      }
      refToSlot.clear();
      return occupiedRefs;
    }

    candBuf.length = 0;
    const maxR2 = maxDist * maxDist;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c.d2 <= maxR2) candBuf.push(c);
    }
    if (candBuf.length > maxSlots) {
      candBuf.sort((a, b) => a.d2 - b.d2);
      candBuf.length = maxSlots;
    }
    for (let i = 0; i < candBuf.length; i++) chosenSet.add(candBuf[i].ref);

    // Release slots whose previously bound citizen walked out of range
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s];
      if (slot.boundRef && !chosenSet.has(slot.boundRef)) {
        refToSlot.delete(slot.boundRef);
        slot.boundRef = null;
        slot.holder.visible = false;
      }
    }

    const fadeAlpha = Math.min(1.0, dt * 8.5);
    for (let i = 0; i < candBuf.length; i++) {
      const c = candBuf[i];
      let slot = refToSlot.get(c.ref);
      let freshlyBound = false;
      if (!slot) {
        for (let s = 0; s < slots.length; s++) {
          if (!slots[s].boundRef) {
            slot = slots[s];
            break;
          }
        }
        if (!slot) continue;
        slot.boundRef = c.ref;
        refToSlot.set(c.ref, slot);
        freshlyBound = true;
      }

      occupiedRefs.add(c.ref);
      slot.holder.visible = true;
      for (const caster of slot.casters) caster.castShadow = walkingShadows && c.d2 < 16 * 16;
      slot.holder.position.set(c.x, c.y, c.z);
      slot.holder.rotation.set(0, c.yaw, 0);
      const dna = c.dna || null;
      const finalScale = dna ? (c.scale * dna.heightScale) : c.scale;
      slot.holder.scale.setScalar(finalScale);

      if (c.tint !== undefined && c.tint !== slot.lastTint) {
        slot.uClothTint.value.setHex(c.tint);
        slot.lastTint = c.tint;
      }
      if (c.tintStrength !== undefined) {
        slot.uTintStrength.value = c.tintStrength;
      }
      if (freshlyBound) {
        if (dna) {
          slot.uSecondaryTint.value.setHex(dna.secondaryTint);
          slot.uSecondaryStrength.value = dna.secondaryStrength;
          slot.uSkinToneShift.value.set(dna.skinShift[0], dna.skinShift[1], dna.skinShift[2]);
          slot.uHairAgeGray.value = dna.ageGray;
        } else {
          slot.uSecondaryStrength.value = 0.0;
          slot.uSkinToneShift.value.set(1.0, 1.0, 1.0);
          slot.uHairAgeGray.value = 0.0;
        }
      }

      const targetWalkW = c.isMoving ? 1.0 : 0.0;
      if (freshlyBound) {
        slot.walkWeight = targetWalkW;
        if (slot.walkAct && walkClip) {
          const gait = walkClip.strideMeters && Number.isFinite(c.gait) ? c.gait : (c.phase || 0) / (Math.PI * 2);
          slot.walkAct.time = ((gait % 1 + 1) % 1) * (walkClip.duration || 1);
        }
        if (slot.idleAct && idleClip) {
          slot.idleAct.time = (((c.phase || 0) / (Math.PI * 2)) % 1 + 1) % 1 * (idleClip.duration || 2.0);
        }
      } else {
        slot.walkWeight += (targetWalkW - slot.walkWeight) * fadeAlpha;
      }

      if (slot.walkAct) {
        slot.walkAct.setEffectiveWeight(slot.walkWeight);
        // Fitted clips carry their ground distance per cycle. Keep their
        // stance foot fixed as stature, pace and world scale change.
        const stride = walkClip?.strideMeters;
        if (c.distanceClock) {
          slot.walkAct.time = c.gait * walkClip.duration;
          slot.walkAct.timeScale = 0;
        } else {
          slot.walkAct.timeScale = c.isMoving && stride && c.metresPerSecond > 0
            ? c.metresPerSecond * walkClip.duration / (stride * finalScale * baseScale)
            : (c.animSpeed ?? 1.05) * (dna ? dna.strideSpeedMul : 1);
        }
      }
      if (slot.idleAct) {
        slot.idleAct.setEffectiveWeight(1.0 - slot.walkWeight);
        slot.idleAct.timeScale = 0.85 * (dna ? dna.strideSpeedMul : 1.0);
      }
      slot.advance(slot.mixer,dt);
      if(slot.paramKit?.teaCup && !c.seat)slot.paramKit.teaCup.visible=false;
      if (slot.paramKit?.seedlings) slot.paramKit.seedlings.visible=false;
      if (dna && slot.paramKit) {
        applyParametricDNAFrame(slot.paramKit, dna, freshlyBound);
      }
      if (c.choreography) {
        applyPerformanceChoreography(slot.holder.children[0], slot.paramKit,
          c.choreography, c.elapsed, c.phase, c.effort, c.brush, c.seat);
      }
    }

    return occupiedRefs;
  };

  return { group: poolGroup, update, occupiedRefs };
}

/**
 * 浏览器端异步加载 5 套 Blender 5.2 雕刻骨骼北宋人物 .glb 资产包（Node 测试安全空返回！）：
 *  - song-scholar  (文士道袍 / 东坡巾)
 *  - song-lady     (宋代贵女褙子百褶裙 / 朝天髻金钗)
 *  - song-guard    (大宋禁军兜鍪扎甲 / 护心镜)
 *  - song-official (北宋文官展脚幞头 / 绯紫公服长髯)
 *  - song-commoner (市井百姓包巾短褐)
 */
const MAINWORLD_HUMAN_PRIORITY = [
  'song-scholar',
  'song-scholar-white',
  'song-monk',
  'song-commoner',
  'song-guard',
  'song-patrol',
  'song-lady',
  'song-merchant',
  'song-laborer',
  'song-porter',
  'song-woman',
  'song-boy',
  'song-girl',
  'song-official',
  'song-lady-cloak',
  'song-peasant-woman',
  'song-woman-tan',
  'song-elder-woman',
  'song-elder-matron',
  'song-lady-celadon',
  'song-lady-ivory',
  'song-lady-plum',
  'song-lady-cyan',
  'song-kid-straw',
  'song-boy-toddler',
];
const MAINWORLD_HUMAN_PRIORITY_INDEX = new Map(
  MAINWORLD_HUMAN_PRIORITY.map((key, index) => [key, index]),
);
const humanPackLoadCache = new Map();

const padIndexedMorphGeometry = (geo, padTo = 4096) => {
  if (!geo?.index || !geo.attributes?.position) return geo;
  const vCount = geo.attributes.position.count;
  if (vCount <= 0 || vCount >= padTo) return geo;
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const padAttr = attr => {
    if (!attr || attr.count !== vCount) return attr;
    const Ctor = attr.array.constructor;
    const out = new Ctor(padTo * attr.itemSize);
    out.set(attr.array);
    return new THREE.BufferAttribute(out, attr.itemSize, attr.normalized);
  };
  for (const k of Object.keys(geo.attributes)) {
    geo.setAttribute(k, padAttr(geo.attributes[k]));
  }
  for (const mk of Object.keys(geo.morphAttributes)) {
    const list = geo.morphAttributes[mk];
    if (Array.isArray(list)) {
      geo.morphAttributes[mk] = list.map(padAttr);
    }
  }
  return geo;
};

export const palaceHumanManifest='./assets/humans/palace/manifest.json';

export function loadRealSongHumanPack(manifestUrlOrOpts = './assets/humans/manifest.json', maybeOpts = null) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }
  let manifestUrl = './assets/humans/manifest.json';
  let onBatch = null;
  if (typeof manifestUrlOrOpts === 'string') {
    manifestUrl = manifestUrlOrOpts;
    onBatch = typeof maybeOpts === 'function' ? maybeOpts : (typeof maybeOpts?.onBatch === 'function' ? maybeOpts.onBatch : null);
  } else if (manifestUrlOrOpts && typeof manifestUrlOrOpts === 'object') {
    manifestUrl = manifestUrlOrOpts.manifestUrl || './assets/humans/manifest.json';
    onBatch = typeof manifestUrlOrOpts.onBatch === 'function' ? manifestUrlOrOpts.onBatch : null;
  }

  const existing = humanPackLoadCache.get(manifestUrl);
  if (existing) {
    if (onBatch) {
      if (Object.keys(existing.partial).length > 0) {
        const snapshot = { ...existing.partial };
        Promise.resolve().then(() => {
          try {
            onBatch(snapshot);
          } catch (err) {
            console.warn('[song-human-pipeline] onBatch 回调异常:', err?.message || err);
          }
        });
      }
      if (!existing.done) existing.listeners.add(onBatch);
    }
    return existing.promise;
  }

  const state = {
    partial: {},
    done: false,
    listeners: new Set(),
    promise: null,
  };
  if (onBatch) state.listeners.add(onBatch);

  const gltfLoader = createSongGLTFLoader();
  state.promise = waitForAsyncBootGate()
    .then(() => fetch(manifestUrl))
    .then(res => (res.ok ? res.json() : null))
    .then(async manifest => {
      if (!manifest?.humans) return null;
      const result = {};
      const entries = Object.entries(manifest.humans)
        .map((entry, idx) => ({
          entry,
          idx,
          prio: MAINWORLD_HUMAN_PRIORITY_INDEX.has(entry[0])
            ? MAINWORLD_HUMAN_PRIORITY_INDEX.get(entry[0])
            : MAINWORLD_HUMAN_PRIORITY.length + idx,
        }))
        .sort((a, b) => a.prio - b.prio)
        .map(item => item.entry);

      // 每批错峰下载 2 套并在贴图降采样与 CPU 蒙皮烘焙前让出事件循环，每批完成立即通过 onBatch 渐进推送！
      const BATCH_SIZE = 2;
      for (let bi = 0; bi < entries.length; bi += BATCH_SIZE) {
        await waitForCrowdStream();
        const batch = entries.slice(bi, bi + BATCH_SIZE);
        const loadedBatch = await Promise.all(batch.map(async ([key, cfg]) => {
          try {
            const [gltf, distant] = await Promise.all([
              new Promise((resolve, reject) => gltfLoader.load(cfg.url, resolve, undefined, reject)),
              streamCrowdPose(cfg),
            ]);
            const lod1Gltf = !distant && cfg.lod1Url
              ? await new Promise(resolve => gltfLoader.load(cfg.lod1Url, resolve, undefined, () => resolve(null)))
              : null;
            return { key, cfg, gltf, lod1Gltf, distant };
          } catch (err) {
            console.warn(`[song-human-pipeline] 加载 ${key} (${cfg.url}) 失败，保持程序化回退:`, err?.message || err);
            return null;
          }
        }));
        let batchAdded = 0;
        for (const item of loadedBatch) {
          if (!item?.gltf) continue;
          const { key, cfg, gltf, lod1Gltf, distant } = item;
          try {
            let skinnedMesh = null;
            gltf.scene.traverse(o => {
              if (o.isSkinnedMesh && !skinnedMesh) skinnedMesh = o;
            });
            if (!skinnedMesh) continue;

            const cloth = cfg.tailoring === 'courtyard';
            await downscaleMaterialTextures(gltf.scene, { beforeResize: waitForCrowdStream, mapMax: cloth ? 1024 : 512, normMax: 512, ormMax: 256 });
            const walkClip = gltf.animations?.find(a => a.name === (cfg.walkClip || 'Walk')) || gltf.animations?.[0] || null;
            const idleClip = gltf.animations?.find(a => a.name === (cfg.idleClip || 'Idle')) || walkClip;
            if (cfg.strideMeters && walkClip) walkClip.strideMeters = cfg.strideMeters;
            const srcMaterial = skinnedMesh.material;
            if (srcMaterial?.map) srcMaterial.map.colorSpace = THREE.SRGBColorSpace;

            let morphScene = gltf.scene;
            let morphSkinned = skinnedMesh;
            let morphWalkClip = walkClip;
            if (lod1Gltf) {
              let lod1Sk = null;
              lod1Gltf.scene.traverse(o => { if (o.isSkinnedMesh && !lod1Sk) lod1Sk = o; });
              const lod1Clip = lod1Gltf.animations?.find(a => a.name === (cfg.walkClip || 'Walk')) || lod1Gltf.animations?.[0] || null;
              if (lod1Sk && lod1Clip) {
                morphScene = lod1Gltf.scene;
                morphSkinned = lod1Sk;
                morphWalkClip = lod1Clip;
              }
            }

            await yieldMacro();
            // Keep exact 1:1 real-world Blender metric scale (targetHeight: null) so SkinnedMesh & Morph match seamlessly!
            // Gesture-only casts drive both tiers with the same live skeleton.
            const baked = distant ?? (!cfg.rigOnly && morphWalkClip
              ? bakeCrowdPose(morphScene,morphSkinned,morphWalkClip,cfg,
                  morphScene === gltf.scene ? idleClip :
                    lod1Gltf.animations?.find(a=>a.name === (cfg.idleClip || 'Idle')))
              : null);
            if (baked?.geometry) {
              padIndexedMorphGeometry(baked.geometry, 4096);
            }

            // Tailored costumes deliberately share the bind pose,
            // joint order and atlas between tiers. Keep just their small skin
            // geometry for live IK at range. Textures are still released.
            const joints=distant?.joints??(cloth&&morphSkinned!==skinnedMesh
              ?morphSkinned.skeleton.bones.map(b=>b.name):null);
            const sameSkeleton=joints&&skinnedMesh.skeleton.bones.length===joints.length
              &&skinnedMesh.skeleton.bones.every((b,i)=>joints[i]===b.name);
            const distantGeometry=sameSkeleton?(distant?.skin??morphSkinned.geometry):null;
            if (lod1Gltf) {
              lod1Gltf.scene.traverse(o => {
                if (o.isMesh) {
                  if(o.geometry!==distantGeometry)o.geometry?.dispose?.();
                  const ms = Array.isArray(o.material) ? o.material : [o.material];
                  for (const m of ms) {
                    if (!m) continue;
                    m.map?.dispose?.();
                    m.normalMap?.dispose?.();
                    m.roughnessMap?.dispose?.();
                    m.metalnessMap?.dispose?.();
                    m.dispose?.();
                  }
                }
              });
            }

            const entryObj = {
              id: key,
              kind: 'skinned',
              sourceScene: gltf.scene,
              distantGeometry,
              srcMaterial,
              walkClip,
              idleClip,
              geometry: baked?.geometry || null,
              baseScale: 1.0,
              yOffset: baked?.offset?.y ?? 0,
              targetHeight: cfg.targetHeight ?? 1.75,
              strideMeters: cfg.strideMeters,
            };
            result[key] = entryObj;
            state.partial[key] = entryObj;
            batchAdded++;
          } catch (err) {
            console.warn(`[song-human-pipeline] 烘焙 ${key} 失败，保持程序化回退:`, err?.message || err);
          }
        }
        if (batchAdded > 0 && state.listeners.size > 0) {
          const snapshot = { ...state.partial };
          for (const listener of state.listeners) {
            try {
              listener(snapshot);
            } catch (err) {
              console.warn('[song-human-pipeline] onBatch 回调异常:', err?.message || err);
            }
          }
        }
      }
      return Object.keys(result).length ? result : null;
    })
    .catch(() => null)
    .finally(() => {
      state.done = true;
      state.listeners.clear();
    });

  humanPackLoadCache.set(manifestUrl, state);
  return state.promise;
}

// ============================================================================
// 室内精装 / 近景陈设人物自动真骨骼升级注册表（浏览器端无缝升级，Node 测试零影响！）
// ============================================================================
const showcaseActorRegistry = [];
let showcasePackRequested = false;
let showcaseHumanPack = null;
let showcaseNextMountTime = 0;

function requestShowcaseHumanPack() {
  if (showcasePackRequested) return;
  showcasePackRequested = true;
  const mergeShowcasePack = partialPack => {
    if (!partialPack) return;
    showcaseHumanPack = showcaseHumanPack
      ? { ...showcaseHumanPack, ...partialPack }
      : { ...partialPack };
  };
  loadRealSongHumanPack('./assets/humans/manifest.json', { onBatch: mergeShowcasePack })
    .then(mergeShowcasePack);
}

// ============================================================================
// 全局 25 套北宋人物池化 LOD 管理器（覆盖主世界 18 个城镇/乡野/寺观/边塞/舟楫/小品模块！）
// - 凡浏览器端 buildSongFigure / buildAnimatedSongWalker 非坐姿人物自动登记，
//   彻底告别主世界残留的程序化木偶，全量升级为 Blender 5.2 全精雕骨骼人物 + 发丝胡须微雕！
// - 远/中景 (40m..240m): 按原型合批至 25 组轻量 LOD1 GPU Morph InstancedMesh（零内存暴涨！）
// - 近景 (<= 40m): 自动提升为真骨骼 SkinnedMesh + AnimationMixer + 完整参数化 DNA 微雕！
// ============================================================================
const pooledWorldHumans = [];
const distanceCulledFigures = [];
const pooledRecordsByArch = new Map();
let pooledIndexedCount = 0;
let pooledPackRequested = false;
let pooledHumanPack = null;
let pooledSceneMounted = false;
let pooledGroupRoot = null;
let pooledContacts = null;
const pooledArchBuckets = new Map();
const _pWorldPos = new THREE.Vector3();
const _pDummy = new THREE.Object3D();
const _pColor = new THREE.Color();
let pooledTick = 0;
let pooledElapsed = 0;
let procCullTick = 0;
let procCullCamX = Infinity;
let procCullCamZ = Infinity;

export function registerDistanceCulledFigure(group, maxDist = 155) {
  if (typeof window === 'undefined' || !group) return;
  distanceCulledFigures.push({
    group,
    maxR2: maxDist * maxDist,
    wx: 0,
    wz: 0,
    initWorld: false,
    isMoving: false,
    movingChecked: false,
  });
}

function setPlaceholderChildrenVisible(placeholder, vis) {
  const ch = placeholder.children;
  for (let i = 0; i < ch.length; i++) {
    if (ch[i].visible !== vis) ch[i].visible = vis;
  }
}

function pickPooledHumanArchetype(role = 'villager', seed = 1, carrying = false) {
  const s = Math.abs(Math.floor(seed * 97 + (role ? role.length * 13 : 0)));
  const r = String(role || 'villager').toLowerCase();
  let pool = null;
  let dnaRole = 'townsfolk';
  if (r === 'imperialguard') {
    pool = ['song-guard'];
    dnaRole = 'imperialGuard';
  } else if (r === 'soldier' || r === 'guard' || r === 'general' || r === 'warrior' || r === 'swordsman' || r === 'citysoldier' || r === 'sentry') {
    pool = ['song-guard', 'song-patrol'];
    dnaRole = s % 2 === 0 ? 'imperialGuard' : 'citySoldier';
  } else if (r === 'bailiff' || r === 'official' || r === 'courtofficial' || r === 'magistrate' || r === 'minister') {
    pool = r === 'bailiff' ? ['song-patrol', 'song-official'] : ['song-official'];
    dnaRole = r === 'bailiff' && s % 2 === 0 ? 'citySoldier' : 'courtOfficial';
  } else if (r === 'emperor') {
    pool = ['song-official'];
    dnaRole = 'courtOfficial';
  } else if (r === 'empress') {
    pool = ['song-lady-cloak'];
    dnaRole = 'lady';
  } else if (r === 'monk' || r === 'abbot' || r === 'priest') {
    pool = ['song-monk'];
    dnaRole = 'scholar';
  } else if (r === 'taoist' || r === 'daoist' || r === 'hermit' || r === 'recluse' || r === 'scholar' || r === 'poet' || r === 'elder' || r === 'traveler') {
    pool = ['song-scholar', 'song-scholar-white'];
    dnaRole = 'scholar';
  } else if (r === 'lady' || r === 'dancer' || r === 'noblewoman' || r === 'maid' || r === 'parasollady' || r === 'palaceattendant') {
    pool = ['song-lady', 'song-lady-cloak', 'song-lady-ivory', 'song-lady-plum', 'song-lady-cyan', 'song-lady-celadon'];
    dnaRole = 'lady';
  } else if (r === 'merchant' || r === 'vendor' || r === 'host' || r === 'shopkeeper' || r === 'innkeeper' || r === 'hawker') {
    pool = ['song-merchant', 'song-commoner'];
    dnaRole = 'merchant';
  } else if (r === 'washer' || r === 'woman' || r === 'wife') {
    pool = ['song-woman', 'song-woman-tan', 'song-peasant-woman', 'song-elder-woman', 'song-elder-matron'];
    dnaRole = 'townsfolk';
  } else if (r === 'farmer' || r === 'fisherman' || r === 'rafter' || r === 'porter' || r === 'laborer' || r === 'groom' || r === 'sailor' || r === 'boatman' || r === 'woodcutter' || r === 'forester' || r === 'herder' || r === 'shepherd') {
    // A yoked load occupies the right hand. Leave the hands clear for
    // handling a boat, reins and the chore-specific tools.
    pool = r === 'porter' || (r === 'laborer' && carrying)
      ? ['song-porter'] : ['song-laborer', 'song-commoner'];
    dnaRole = 'porter';
  } else if (r === 'kiteflier') {
    pool = ['song-commoner', 'song-scholar', 'song-lady'];
    dnaRole = 'townsfolk';
  } else if (r === 'child' || r === 'boy' || r === 'girl') {
    pool = ['song-boy', 'song-boy-toddler', 'song-girl', 'song-kid-straw'];
    dnaRole = 'child';
  } else if (r === 'villager' || r === 'townsfolk' || r === 'citizen' || r === 'commoner' || r === 'guest') {
    pool = carrying
      ? ['song-porter', 'song-laborer', 'song-commoner']
      : ['song-commoner', 'song-woman', 'song-woman-tan', 'song-peasant-woman', 'song-elder-woman', 'song-elder-matron', 'song-merchant', 'song-scholar'];
    dnaRole = carrying ? 'porter' : 'townsfolk';
  } else {
    pool = [
      'song-commoner', 'song-woman', 'song-woman-tan', 'song-peasant-woman',
      'song-elder-woman', 'song-elder-matron', 'song-scholar', 'song-merchant',
    ];
    dnaRole = 'townsfolk';
  }
  const archId = pool[s % pool.length];
  return { archId, dnaRole };
}

function noopUpdateMatrixWorld() {}

function setBranchMatrixFrozen(obj, frozen) {
  if (!obj) return;
  if (frozen) {
    obj.updateMatrixWorld = noopUpdateMatrixWorld;
  } else if (obj.updateMatrixWorld === noopUpdateMatrixWorld) {
    delete obj.updateMatrixWorld;
    obj.updateMatrixWorld(true);
  }
}

function hidePlaceholderProceduralMeshes(placeholder, isMoving = false) {
  if (!placeholder) return;
  const toDetach = [];
  placeholder.traverse(o => {
    if (o.isMesh) {
      o.visible = false;
      o.userData.noConsolidate = true;
    }
    if (o !== placeholder && o.parent === placeholder) {
      toDetach.push(o);
    }
  });
  // 浏览器端真骨骼/实例化人物接管后，直接将 2 万+ 旧程序化肢体子网格从场景树摘除（仅保留轻量锚点 Group），彻底消除每帧场景图空遍历开销！
  if (typeof window !== 'undefined' && toDetach.length > 0) {
    for (let i = 0; i < toDetach.length; i++) {
      placeholder.remove(toDetach[i]);
    }
  }
  if (!isMoving) {
    placeholder.updateWorldMatrix(true, false);
    placeholder.matrixAutoUpdate = false;
    placeholder.matrixWorldAutoUpdate = false;
    placeholder.updateMatrixWorld = noopUpdateMatrixWorld;
  }
}

function findSceneRoot(obj) {
  let cur = obj;
  while (cur && cur.parent) cur = cur.parent;
  return cur && cur.isScene ? cur : null;
}

function isBranchVisible(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function ensurePooledBucket(archId, pack) {
  if (pooledArchBuckets.has(archId)) return pooledArchBuckets.get(archId);
  const hEntry = pack?.[archId];
  if (!hEntry?.geometry || !hEntry?.sourceScene || !pooledGroupRoot) return null;

  const isArmor = archId === 'song-guard' || archId === 'song-patrol';
  const tintStrength = archId === 'song-monk' ? 0.56 : (isArmor ? 0.88 : 0.82);
  const cap = 384;
  const mat = createSongHumanPBRMaterial(hEntry.srcMaterial, {
    isInstancedMorph: true,
    tintStrength,
    archetypeKey: archId,
  });
  const inst = walkingCrowd(hEntry.geometry, mat, cap);
  inst.name = `pooled-world-human-morph-${archId}`;
  inst.frustumCulled = false;
  inst.receiveShadow = true;
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const tmpC = new THREE.Color(0xffffff);
  for (let i = 0; i < cap; i++) inst.setColorAt(i, tmpC);
  if (inst.instanceColor) {
    inst.instanceColor.setUsage(THREE.DynamicDrawUsage);
    inst.instanceColor.needsUpdate = true;
  }
  // Initialise the complete buffer before hiding this group for warmup.
  const driver = createInstancedMorphDriver(inst);
  inst.count = 0;
  inst.visible = false;

  // 近景真骨骼池（SkeletonUtils.clone）改为首次进入 <=40m 近景时按需懒创建，启动瞬间零多余骨骼克隆开销！
  const bk = {
    archId,
    hEntry,
    inst,
    cap,
    driver,
    nearPool: null,
    tintStrength,
    records: pooledRecordsByArch.get(archId) || [],
    visibleRecs: [],
    nearCands: [],
    occupied: new Set(),
    prevOccupied: new Set(),
    mounted: false,
    syncedAfterMount: false,
  };
  precompileObjectAsync(inst).then(() => {
    if (pooledGroupRoot && !inst.parent) pooledGroupRoot.add(inst);
    bk.mounted = Boolean(inst.parent);
  });
  pooledArchBuckets.set(archId, bk);
  return bk;
}

export function registerPooledWorldHuman(placeholderGroup, {
  role = 'villager',
  seed = 1,
  carrying = false,
  isWalker = false,
  robeColor = null,
  robeHex = null,
} = {}) {
  if (typeof window === 'undefined' || !placeholderGroup) return;
  placeholderGroup.userData.keepEmpty = true;
  placeholderGroup.traverse(o => {
    if (o.isMesh) o.userData.noConsolidate = true;
  });
  const { archId, dnaRole } = pickPooledHumanArchetype(role, seed, carrying);
  const dna = computeCitizenParametricDNA(Math.abs(Math.floor(seed * 31 + 17)), dnaRole, archId);
  const resolvedRobeColor = robeColor ?? robeHex;
  if (resolvedRobeColor != null) dna.primaryTint = resolvedRobeColor;
  else if (String(role).toLowerCase() === 'emperor') dna.primaryTint = courtRobes.emperor;
  else if (String(role).toLowerCase() === 'empress') dna.primaryTint = courtRobes.empress;
  const rec = {
    placeholder: placeholderGroup,
    archId,
    rawRole: role,
    dnaRole,
    dna,
    isWalker: Boolean(isWalker),
    phase: ((Math.abs(seed * 1.37) % 1) * Math.PI * 2),
    hiddenProc: false,
    registeredInBucket: false,
    cachedStatic: false,
    wx: 0,
    wy: 0,
    wz: 0,
    yaw: 0,
    sc: 1.0,
  };
  pooledWorldHumans.push(rec);

  if (!pooledPackRequested) {
    pooledPackRequested = true;
    const mergePooledPack = partialPack => {
      if (!partialPack) return;
      pooledHumanPack = pooledHumanPack
        ? { ...pooledHumanPack, ...partialPack }
        : { ...partialPack };
    };
    loadRealSongHumanPack('./assets/humans/manifest.json', { onBatch: mergePooledPack })
      .then(mergePooledPack);
  }
}

let pooledPrevCamX = NaN;
let pooledPrevCamZ = NaN;
let pooledFastCooldown = 0;
let pooledNextBucketTime = 0;
let pooledNextNearPoolTime = 0;

// 占位回退与替换 Morph 绘制共用同一视距边界（120m），彻底杜绝 100m 接管后退至 120m 处人物凭空隐身或中远景回显木偶人！
const POOLED_HUMAN_DRAW_DIST = 120;
const POOLED_HUMAN_DRAW_DIST_R2 = POOLED_HUMAN_DRAW_DIST * POOLED_HUMAN_DRAW_DIST;

function setsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const v of a) {
    if (!b.has(v)) return false;
  }
  return true;
}

function updateProceduralFigureDistanceCull(camPos) {
  if (!camPos || !Number.isFinite(camPos.x) || !Number.isFinite(camPos.z)) return;
  const cx = camPos.x;
  const cz = camPos.z;
  procCullTick++;
  const movedSq = (cx - procCullCamX) ** 2 + (cz - procCullCamZ) ** 2;
  if (procCullTick > 2 && movedSq < 100 && (procCullTick % 12) !== 0) return;
  procCullCamX = cx;
  procCullCamZ = cz;

  const PROC_CULL_R2 = POOLED_HUMAN_DRAW_DIST_R2;
  for (let i = 0; i < pooledWorldHumans.length; i++) {
    const rec = pooledWorldHumans[i];
    if (rec.hiddenProc) continue;
    const ph = rec.placeholder;
    if (!ph || !ph.parent) continue;
    if (!rec.initWorld || rec.isMovingParent || (procCullTick % 24) === 0) {
      ph.updateWorldMatrix(true, false);
      rec.initWorld = true;
    }
    const e = ph.matrixWorld.elements;
    const dx = e[12] - cx;
    const dz = e[14] - cz;
    const inRange = (dx * dx + dz * dz) <= PROC_CULL_R2;
    if (rec._procVis !== inRange) {
      rec._procVis = inRange;
      setPlaceholderChildrenVisible(ph, inRange);
      if (!rec.isMovingParent) setBranchMatrixFrozen(ph, !inRange);
    }
  }

  for (let i = 0; i < distanceCulledFigures.length; i++) {
    const item = distanceCulledFigures[i];
    const g = item.group;
    if (!g || !g.parent) continue;
    if (!item.movingChecked) {
      item.movingChecked = true;
      let p = g.parent;
      while (p) {
        if (typeof p.name === 'string' && /raft|boat|ship|louchuan|skiff|ferry|carriage|walker|patrol|vessel|crew|fisher|procession/i.test(p.name)) {
          item.isMoving = true;
          break;
        }
        p = p.parent;
      }
    }
    if (!item.initWorld || item.isMoving) {
      g.updateWorldMatrix(true, false);
      const e = g.matrixWorld.elements;
      item.wx = e[12];
      item.wz = e[14];
      item.initWorld = true;
    }
    const dx = item.wx - cx;
    const dz = item.wz - cz;
    const inRange = (dx * dx + dz * dz) <= item.maxR2;
    if (g.visible !== inRange) {
      g.visible = inRange;
      setBranchMatrixFrozen(g, !inRange);
    }
  }
}

export function preparePooledContacts(scene) {
  if(!pooledWorldHumans.length)return;
  if(!pooledSceneMounted){
    pooledGroupRoot = new THREE.Group();
    pooledGroupRoot.name = 'pooled-world-humans-lod';
    scene.add(pooledGroupRoot);
    pooledSceneMounted = true;
  }
  pooledContacts ??= createGroundShade(pooledGroupRoot,512,'local-traveller-contacts',{opacity:.66,walker:true});
  return pooledContacts.mesh;
}

function updatePooledWorldHumans(dt, camPos, maxDist = 48, light = null) {
  updateProceduralFigureDistanceCull(camPos);
  if (!pooledHumanPack || !pooledWorldHumans.length) return;

  if (!pooledSceneMounted) {
    for (let i = 0; i < pooledWorldHumans.length; i++) {
      const sc = findSceneRoot(pooledWorldHumans[i].placeholder);
      if (sc) {
        preparePooledContacts(sc);
        break;
      }
    }
    if (!pooledSceneMounted) return;
  }

  // 将新登记的占位人物归入轻量级按原型分组表（绝不提前摘除尚未加载或尚未就绪的占位网格，防止未就绪人物消失！）
  const detectMovingAncestor = (obj, roleStr) => {
    if (/^(rafter|boatman|sailor|fisherman|passenger|rower|helmsman|ferryman|crew|emperor|empress|dancer|musician)$/i.test(roleStr || '')) return true;
    let p = obj;
    while (p) {
      if (typeof p.name === 'string' && /raft|boat|ship|louchuan|skiff|ferry|carriage|walker|patrol|vessel|crew|fisher|stage|dancer|musician|performance|procession|palanquin|litter|tow/i.test(p.name)) {
        return true;
      }
      p = p.parent;
    }
    return false;
  };
  while (pooledIndexedCount < pooledWorldHumans.length) {
    const rec = pooledWorldHumans[pooledIndexedCount++];
    let arr = pooledRecordsByArch.get(rec.archId);
    if (!arr) {
      arr = [];
      pooledRecordsByArch.set(rec.archId, arr);
    }
    arr.push(rec);
    rec.isMovingParent = rec.isWalker || detectMovingAncestor(rec.placeholder, rec.rawRole);
    if (rec.isMovingParent) {
      setBranchMatrixFrozen(rec.placeholder, false);
    }
    const existingBk = pooledArchBuckets.get(rec.archId);
    if (existingBk) {
      existingBk.syncedAfterMount = false;
    }
  }

  pooledTick++;
  pooledElapsed += dt;
  const hasCam = Boolean(camPos && Number.isFinite(camPos.x) && Number.isFinite(camPos.z));
  const cx = hasCam ? camPos.x : 0;
  const cz = hasCam ? camPos.z : 0;
  let camSpeed = 0;
  if (hasCam && Number.isFinite(pooledPrevCamX) && dt > 1e-4) {
    camSpeed = Math.hypot(cx - pooledPrevCamX, cz - pooledPrevCamZ) / dt;
  }
  if (hasCam) {
    pooledPrevCamX = cx;
    pooledPrevCamZ = cz;
  }
  if (camSpeed > 15) pooledFastCooldown = 0.55;
  else pooledFastCooldown = Math.max(0, pooledFastCooldown - dt);
  const isFastFlight = pooledFastCooldown > 0;
  const NEAR_R = Math.min(22, Math.max(18, maxDist * 0.65));
  const NEAR_R2 = NEAR_R * NEAR_R;
  const FAR_R2 = POOLED_HUMAN_DRAW_DIST_R2;
  const shadows = Boolean(light?.walkingShadows);
  const view=light?.view;

  // 近景真骨骼池适度扩充：令街肆/教坊廊客近景 10 人同屏保持真骨骼生动呼吸与招手（绝无半身呆立塑像感！）
  let lazyCreatedThisFrame = 0;
  let lazyNearPoolsThisFrame = 0;
  let pooledSkinnedBudgetLeft = isFastFlight ? 0 : 10;
  let bIdx = 0;
  for (const [archId, recs] of pooledRecordsByArch.entries()) {
    bIdx++;
    if (!recs.length) continue;
    let bk = pooledArchBuckets.get(archId);
    // 已建桶但异步预编译尚未挂入场景时保留占位网格可见，避免出现空亭/隐身闪烁
    if (bk && !bk.inst.parent) continue;
    // 已建桶且已完成首次挂载同步后，按 4 帧轮巡刷新（低速静止时近景骨骼动画仍保持 60fps 全速播放，远景 Morph 动画省 75% CPU 遍历；
    // 若近景真骨骼接管集合发生变化，则立即穿透重排 Morph 槽位，杜绝跨界双绘或隐身帧！）
    let nearUpdatedInThrottle = false;
    if (!view?.changed && bk && bk.syncedAfterMount && pooledTick > 6 && camSpeed < 12 && ((bIdx % 4) !== (pooledTick % 4)) && !bk.records?.some(r => r.isMovingParent)) {
      bk.prevOccupied.clear();
      for (const r of bk.occupied) bk.prevOccupied.add(r);
      if (!isFastFlight && bk.nearPool && bk.nearCands.length > 0 && pooledSkinnedBudgetLeft > 0) {
        const candsForPool = bk.nearCands.length > pooledSkinnedBudgetLeft
          ? bk.nearCands.slice(0, pooledSkinnedBudgetLeft)
          : bk.nearCands;
        bk.occupied = bk.nearPool.update(dt, candsForPool, shadows);
        pooledSkinnedBudgetLeft = Math.max(0, pooledSkinnedBudgetLeft - bk.occupied.size);
        nearUpdatedInThrottle = true;
      } else if (bk.nearPool && bk.occupied.size > 0) {
        bk.occupied = bk.nearPool.update(dt, []);
        nearUpdatedInThrottle = true;
      }
      if (setsEqual(bk.prevOccupied, bk.occupied)) {
        continue;
      }
    }
    if (!bk) {
      // 仅当该原型 GLB 已流式加载就绪时才尝试建桶，未加载原型保持占位可见！
      const hEntry = pooledHumanPack[archId];
      if (!hEntry?.geometry || !hEntry?.sourceScene) continue;
      // 疾飞抵达山亭时不跳过轻量 Morph 桶创建（单帧最多创建 4 桶、0.04s 短冷却，仅对重型真骨骼 LOD 池保留疾飞节流！）
      if (lazyCreatedThisFrame >= 4 || (lazyCreatedThisFrame === 0 && pooledElapsed < pooledNextBucketTime)) continue;
      let hasNearby = false;
      for (let i = 0; i < recs.length; i++) {
        const rec = recs[i];
        const ph = rec.placeholder;
        if (!ph.parent || !isBranchVisible(ph)) continue;
        if (!rec.initWorld || rec.isMovingParent) {
          ph.updateWorldMatrix(true, false);
          rec.initWorld = true;
        }
        const e = ph.matrixWorld.elements;
        rec.wx = e[12];
        rec.wy = e[13];
        rec.wz = e[14];
        rec.yaw = Math.atan2(e[8], e[10]);
        if (!rec.scInit) {
          const sy = Math.hypot(e[4], e[5], e[6]);
          rec.sc = (Number.isFinite(sy) && sy > 0.25 && sy < 4.0) ? sy : 1.0;
          rec.scInit = true;
        }
        const dx = rec.wx - cx;
        const dz = rec.wz - cz;
        if (!hasCam || dx * dx + dz * dz <= FAR_R2) {
          hasNearby = true;
          break;
        }
      }
      if (!hasNearby) continue;
      bk = ensurePooledBucket(archId, pooledHumanPack);
      if (!bk) continue;
      lazyCreatedThisFrame++;
      if (!bk.inst.parent) continue;
    }

    // 阶段 1：收集本帧视距内可见人物变换与近景真骨骼候选列表（先于 nearPool 与 Morph 装填，确保两层严格互斥无延迟！）
    bk.visibleRecs.length = 0;
    bk.nearCands.length = 0;
    for (let i = 0; i < recs.length; i++) {
      const rec = recs[i];
      const ph = rec.placeholder;
      if (!ph.parent || !isBranchVisible(ph)) continue;

      // 始终实时读取 ph.matrixWorld（对移动竹筏/楼船/渔舟上的艄公与乘客同步刷新父级世界矩阵），彻底杜绝船走人留、凌空漂浮或立于水面！
      if (!rec.initWorld || rec.isMovingParent) {
        ph.updateWorldMatrix(true, false);
        rec.initWorld = true;
      }
      const e = ph.matrixWorld.elements;
      rec.wx = e[12];
      rec.wy = e[13];
      rec.wz = e[14];

      const dx = rec.wx - cx;
      const dz = rec.wz - cz;
      const d2 = dx * dx + dz * dz;
      if (hasCam && d2 > FAR_R2) continue;
      if (view && !view.sees(rec.wx,rec.wy+1,rec.wz,2.63)) continue;

      rec.yaw = Math.atan2(e[8], e[10]);
      if (!rec.scInit) {
        const sy = Math.hypot(e[4], e[5], e[6]);
        rec.sc = (Number.isFinite(sy) && sy > 0.25 && sy < 4.0) ? sy : 1.0;
        rec.scInit = true;
      }

      if (rec.isWalker) paceWalker(rec, pooledElapsed, bk.hEntry?.strideMeters);
      bk.visibleRecs.push(rec);
      if (d2 <= NEAR_R2) {
        bk.nearCands.push({
          ref: rec,
          x: rec.wx,
          y: rec.wy,
          z: rec.wz,
          yaw: rec.yaw,
          scale: rec.sc,
          tint: rec.dna.primaryTint,
          tintStrength: bk.tintStrength,
          dna: rec.dna,
          isMoving: rec.isWalker && rec.metresPerSecond > 0,
          distanceClock: rec.isWalker,
          choreography: ph.userData.welcome?.motion,
          elapsed: ph.userData.welcome?.elapsed,
          gait: rec.gait,
          phase: rec.phase,
          d2,
        });
      }
    }
    if (bk.nearCands.length > 1) {
      bk.nearCands.sort((a, b) => a.d2 - b.d2);
    }

    // 阶段 2：优先执行近景真骨骼 LOD 池建池与本帧更新，算出本帧准确的 bk.occupied 集合
    let occupiedChanged = nearUpdatedInThrottle;
    if (!nearUpdatedInThrottle) {
      bk.prevOccupied.clear();
      for (const r of bk.occupied) bk.prevOccupied.add(r);
      if (!isFastFlight && bk.nearCands.length > 0 && pooledSkinnedBudgetLeft > 0) {
        const candsForPool = bk.nearCands.length > pooledSkinnedBudgetLeft
          ? bk.nearCands.slice(0, pooledSkinnedBudgetLeft)
          : bk.nearCands;
        if (!bk.nearPool && lazyNearPoolsThisFrame < 1 && pooledElapsed >= pooledNextNearPoolTime && bk.hEntry?.sourceScene) {
          lazyNearPoolsThisFrame++;
          pooledNextNearPoolTime = pooledElapsed + 0.18;
          bk.nearPool = createHumanNearSkinnedLODPool({
            parent: pooledGroupRoot,
            sourceScene: bk.hEntry.sourceScene,
            srcMaterial: bk.hEntry.srcMaterial,
            walkClip: bk.hEntry.walkClip,
            idleClip: bk.hEntry.idleClip,
            maxSlots: 3,
            baseScale: 1.0,
            yOffset: bk.hEntry.yOffset ?? 0,
            rotY: 0,
            maxDist: 26,
            tintStrength: bk.tintStrength,
            name: `pooled-world-human-skinned-${archId}`,
          });
        }
        if (bk.nearPool) {
          bk.occupied = bk.nearPool.update(dt, candsForPool, shadows);
          pooledSkinnedBudgetLeft = Math.max(0, pooledSkinnedBudgetLeft - bk.occupied.size);
        }
      } else if (bk.nearPool) {
        bk.occupied = bk.nearPool.update(dt, []);
      }
      occupiedChanged = !setsEqual(bk.prevOccupied, bk.occupied);
    }

    // 阶段 3：基于本帧最新 bk.occupied 装填剩余非真骨骼人物的 Morph 实例槽位，并在交接变化时强制提交 morphTexture！
    const colArr = bk.inst.instanceColor?.array;
    let active = 0;
    let nearbyStride = false;
    for (let i = 0; i < bk.visibleRecs.length; i++) {
      const rec = bk.visibleRecs[i];
      if (bk.occupied.has(rec)) {
        // 近景真骨骼槽位已就绪并接管渲染，安全隐藏旧程序化占位网格
        if (!rec.hiddenProc) {
          hidePlaceholderProceduralMeshes(rec.placeholder, rec.isMovingParent);
          rec.hiddenProc = true;
        }
        rec.registeredInBucket = true;
        continue;
      }
      if (active >= bk.cap) continue;

      _pDummy.position.set(rec.wx, rec.wy, rec.wz);
      _pDummy.rotation.set(0, rec.yaw, 0);
      _pDummy.scale.set(
        rec.sc * rec.dna.shoulderScale,
        rec.sc * rec.dna.heightScale,
        rec.sc * rec.dna.torsoDepth,
      );
      _pDummy.updateMatrix();
      bk.inst.setMatrixAt(active, _pDummy.matrix);
      if (colArr) {
        _pColor.setHex(rec.dna.primaryTint);
        colArr[active * 3] = _pColor.r;
        colArr[active * 3 + 1] = _pColor.g;
        colArr[active * 3 + 2] = _pColor.b;
      }
      if (bk.driver) {
        bk.driver.setPhase(active, rec.gait ?? 0, rec.effort ?? 0);
        if (rec.isWalker && (rec.wx-cx)**2+(rec.wz-cz)**2 < 42**2) nearbyStride = true;
      }
      if (!rec.hiddenProc) {
        hidePlaceholderProceduralMeshes(rec.placeholder, rec.isMovingParent);
        rec.hiddenProc = true;
      }
      rec.registeredInBucket = true;
      active++;
    }

    bk.inst.count = active;
    bk.inst.visible = active > 0;
    if (active > 0) {
      bk.inst.instanceMatrix.clearUpdateRanges?.();
      bk.inst.instanceMatrix.addUpdateRange?.(0, active * 16);
      bk.inst.instanceMatrix.needsUpdate = true;
      if (bk.inst.instanceColor) {
        bk.inst.instanceColor.clearUpdateRanges?.();
        bk.inst.instanceColor.addUpdateRange?.(0, active * 3);
        bk.inst.instanceColor.needsUpdate = true;
      }
      if (bk.driver && (bk.inst.walkCycle || nearbyStride || (bIdx % 3) === (pooledTick % 3) || pooledTick < 4 || !bk.syncedAfterMount || occupiedChanged)) {
        bk.driver.commit();
      }
    }
    bk.syncedAfterMount = true;
  }
  if (light && hasCam) {
    projectLocalContacts(pooledContacts,pooledArchBuckets.values(),cx,cz,light);
  }
  if (lazyCreatedThisFrame > 0) {
    pooledNextBucketTime = pooledElapsed + 0.04;
  }
}

const showcaseActorsRootByScene = new WeakMap();
const _scWorldMat = new THREE.Matrix4();
const _scPos = new THREE.Vector3();
const _scQuat = new THREE.Quaternion();
const _scScale = new THREE.Vector3();

function getShowcaseActorsRoot(sceneRoot) {
  if (!sceneRoot) return null;
  let grp = showcaseActorsRootByScene.get(sceneRoot);
  if (grp && grp.parent === sceneRoot) return grp;
  grp = new THREE.Group();
  grp.name = 'song-skinned-showcase-actors-root';
  grp.userData.noConsolidate = true;
  grp.userData.keepEmpty = true;
  sceneRoot.add(grp);
  showcaseActorsRootByScene.set(sceneRoot, grp);
  return grp;
}

function computeReliableWorldMatrix(obj, outMat) {
  const chain = [];
  let cur = obj;
  while (cur) {
    chain.push(cur);
    if (cur.isScene) break;
    cur = cur.parent;
  }
  outMat.identity();
  for (let i = chain.length - 1; i >= 0; i--) {
    const n = chain[i];
    if (n.matrixAutoUpdate) n.updateMatrix();
    outMat.multiply(n.matrix);
  }
  return outMat;
}

function mountShowcaseActor(rec, pack) {
  if (rec.mounted || !pack) return;
  const entry = pack[rec.archetype];
  if (!entry?.sourceScene) return;
  const host = rec.placeholder;
  if (!host) return;
  const sceneRoot = findSceneRoot(host);
  if (!sceneRoot) return;
  const actorsRoot = getShowcaseActorsRoot(sceneRoot);
  if (!actorsRoot) return;

  // Remove any procedural placeholder meshes completely so staticGroup culling never flips them back visible!
  while (host.children.length > 0) {
    const ch = host.children[0];
    host.remove(ch);
    ch.traverse?.(o => { if (o.isMesh) o.geometry?.dispose?.(); });
  }

  const clone = SkeletonUtils.clone(entry.sourceScene);
  const DEFAULT_PROP_BY_PERF_MODE = {
    dance: 'water_sleeves',
    pipa: 'pipa',
    flute: 'flute',
    drum: 'drumsticks',
    chime: 'mallet',
    guzheng: 'none',
    toast: 'winecup',
    fan: 'folding_fan',
  };
  const dna = {
    ...computeCitizenParametricDNA(rec.seed || 1, rec.role || 'townsfolk', rec.archetype),
    ...(rec.perfMode && DEFAULT_PROP_BY_PERF_MODE[rec.perfMode]
      ? { propType: DEFAULT_PROP_BY_PERF_MODE[rec.perfMode] }
      : null),
    ...(rec.dnaOverrides || {}),
  };
  const mat = createSongHumanPBRMaterial(entry.srcMaterial, {
    isInstancedMorph: false,
    clothTintColor: rec.robeColor ?? dna.primaryTint ?? 0xffffff,
    tintStrength: rec.robeColor != null ? (rec.tintStrength ?? 0.80) : 0.0,
    secondaryTintColor: dna.secondaryTint,
    secondaryStrength: dna.secondaryStrength * 0.75,
    skinShift: dna.skinShift,
    hairAgeGray: dna.ageGray,
    archetypeKey: rec.archetype,
  });
  clone.traverse(o => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = true;
      o.frustumCulled = false;
      o.userData.noConsolidate = true;
      o.material = mat;
    }
  });
  const paramKit = attachParametricRigKit(clone, rec.archetype);

  const scaleFactor = rec.height ? (rec.height / (entry.targetHeight || 1.75)) : 1.0;
  clone.scale.setScalar(scaleFactor);
  clone.position.y = (entry.yOffset || 0) * scaleFactor + (rec.yNudge || 0);
  clone.userData.noConsolidate = true;

  // Mount onto an unfrozen scene-level anchor matching host's exact world transform so frozen staticGroup
  // ancestors (updateMatrixWorld = noop) NEVER freeze SkinnedMesh bone matrices at world origin!
  computeReliableWorldMatrix(host, _scWorldMat);
  _scWorldMat.decompose(_scPos, _scQuat, _scScale);
  const anchor = new THREE.Group();
  anchor.name = `showcase-actor-${rec.archetype}`;
  anchor.position.copy(_scPos);
  anchor.quaternion.copy(_scQuat);
  anchor.scale.copy(_scScale);
  anchor.add(clone);
  actorsRoot.add(anchor);
  anchor.updateMatrixWorld(true);

  const mixer = new THREE.AnimationMixer(clone);
  const walkAct = entry.walkClip ? mixer.clipAction(entry.walkClip) : null;
  const idleAct = entry.idleClip ? mixer.clipAction(entry.idleClip) : null;
  const wBlend = rec.walkWeight > 0 ? THREE.MathUtils.clamp(rec.walkWeight, 0, 1) : (rec.pose === 'walk' ? 1 : 0);
  if (walkAct) {
    walkAct.play();
    walkAct.setEffectiveWeight(wBlend);
    walkAct.time = ((rec.seed || 0) * 0.37) % Math.max(0.1, entry.walkClip.duration || 1.5);
    walkAct.timeScale = (rec.animSpeed ?? 0.88) * dna.strideSpeedMul;
  }
  if (idleAct) {
    idleAct.play();
    idleAct.setEffectiveWeight(1 - wBlend);
    idleAct.time = ((rec.seed || 0) * 0.43) % Math.max(0.1, entry.idleClip.duration || 2.0);
    idleAct.timeScale = 0.85 * dna.strideSpeedMul;
  }
  rec.advance = captureClipPose(paramKit.bones);
  rec.advance(mixer, .016);
  applyParametricDNAFrame(paramKit, dna, true);
  if (rec.perfMode) applyPerformanceChoreography(clone, paramKit, rec.perfMode, pooledElapsed, rec.seed);
  anchor.updateMatrixWorld(true);
  rec.anchor = anchor;
  rec.mixer = mixer;
  rec.clone = clone;
  rec.paramKit = paramKit;
  rec.dna = dna;
  rec.mounted = true;
}

export function registerSkinnedShowcaseActor(placeholderGroup, {
  archetype = 'song-scholar',
  role = null,
  robeColor = null,
  robeHex = null,
  tintStrength = 0.78,
  height = null,
  pose = 'idle',
  walkWeight = 0,
  animSpeed = 0.88,
  perfMode = null,
  followTransform = false,
  mountRange = null,
  animRange = null,
  yNudge = 0,
  seed = 1,
  dnaOverrides = null,
} = {}) {
  if (typeof window === 'undefined' || !placeholderGroup) return;
  // Prevent static consolidation & empty-group pruning from detaching the placeholder before async GLB mount!
  placeholderGroup.userData.keepEmpty = true;
  placeholderGroup.traverse(o => {
    if (o.isMesh) o.userData.noConsolidate = true;
  });
  const rec = {
    placeholder: placeholderGroup,
    archetype,
    role: role || (archetype === 'song-official' ? 'courtOfficial' : archetype === 'song-guard' ? 'imperialGuard' : archetype === 'song-lady' ? 'lady' : 'scholar'),
    robeColor: robeColor ?? robeHex,
    tintStrength,
    height,
    pose,
    walkWeight,
    animSpeed,
    perfMode,
    followTransform: Boolean(followTransform),
    mountRange,
    animRange,
    yNudge,
    seed,
    dnaOverrides,
    mounted: false,
    anchor: null,
    mixer: null,
    clone: null,
    paramKit: null,
    dna: null,
    worldPos: new THREE.Vector3(),
  };
  showcaseActorRegistry.push(rec);
  requestShowcaseHumanPack();
}

export function updateSkinnedShowcaseActors(dt, camPos = null, maxDist = 48, light = null) {
  const safeDt = Math.min(Math.max(dt, 0), 0.1);
  if (pooledWorldHumans.length || distanceCulledFigures.length) {
    updatePooledWorldHumans(safeDt, camPos, maxDist, light);
  } else if (camPos && Number.isFinite(camPos.x) && Number.isFinite(camPos.z)) {
    if (Number.isFinite(pooledPrevCamX) && safeDt > 1e-4) {
      const sp = Math.hypot(camPos.x - pooledPrevCamX, camPos.z - pooledPrevCamZ) / safeDt;
      if (sp > 15) pooledFastCooldown = 0.55;
      else pooledFastCooldown = Math.max(0, pooledFastCooldown - safeDt);
    }
    pooledPrevCamX = camPos.x;
    pooledPrevCamZ = camPos.z;
    pooledElapsed += safeDt;
  }
  if (!showcaseActorRegistry.length) return;
  const defAnimR2 = maxDist * maxDist;
  const defMountR2 = (maxDist + 24) * (maxDist + 24);
  const defVisR2 = (maxDist + 32) * (maxDist + 32);
  const isFastFlight = pooledFastCooldown > 0;
  let mountedThisFrame = 0;
  for (let i = 0; i < showcaseActorRegistry.length; i++) {
    const rec = showcaseActorRegistry[i];
    if (!rec.placeholder?.parent) {
      if (rec.anchor?.parent) rec.anchor.parent.remove(rec.anchor);
      continue;
    }
    if (rec.mounted && rec.anchor && rec.followTransform) {
      computeReliableWorldMatrix(rec.placeholder, _scWorldMat);
      _scWorldMat.decompose(_scPos, _scQuat, _scScale);
      rec.anchor.position.copy(_scPos);
      rec.anchor.quaternion.copy(_scQuat);
      rec.anchor.scale.copy(_scScale);
      rec.anchor.updateMatrixWorld(true);
    }
    let d2 = 0;
    if (camPos) {
      if (rec.anchor) {
        rec.worldPos.copy(rec.anchor.position);
      } else {
        computeReliableWorldMatrix(rec.placeholder, _scWorldMat);
        rec.worldPos.setFromMatrixPosition(_scWorldMat);
      }
      const dx = rec.worldPos.x - camPos.x;
      const dz = rec.worldPos.z - camPos.z;
      d2 = dx * dx + dz * dz;
    }
    const animR2 = rec.animRange ? (rec.animRange * rec.animRange) : defAnimR2;
    const mountR2 = rec.mountRange ? (rec.mountRange * rec.mountRange) : defMountR2;
    const visR2 = rec.mountRange ? ((rec.mountRange + 16) * (rec.mountRange + 16)) : defVisR2;
    if (!rec.mounted) {
      rec.placeholder.visible = !camPos || d2 <= visR2;
      // 仅在玩家低速/漫步且靠近时每帧至多挂载 2 位精雕骨骼人物（0.05s 间隔），0.5s 内舞姬乐工齐聚且零突刺！
      if (showcaseHumanPack && !isFastFlight && mountedThisFrame < 2 && pooledElapsed >= showcaseNextMountTime && (!camPos || d2 <= mountR2)) {
        mountShowcaseActor(rec, showcaseHumanPack);
        if (rec.mounted) {
          mountedThisFrame++;
          if (mountedThisFrame >= 2) showcaseNextMountTime = pooledElapsed + 0.05;
        }
      }
      continue;
    }
    const vis = !camPos || d2 <= visR2;
    if (rec.anchor) rec.anchor.visible = vis;
    else if (rec.clone) rec.clone.visible = vis;
    if (!rec.mixer || !vis || (camPos && d2 > animR2)) continue;
    rec.advance(rec.mixer, safeDt);
    if (rec.paramKit && rec.dna) {
      applyParametricDNAFrame(rec.paramKit, rec.dna, false);
    }
    if (rec.perfMode && rec.clone && rec.paramKit) {
      applyPerformanceChoreography(rec.clone, rec.paramKit, rec.perfMode, pooledElapsed, rec.seed);
    }
  }
}

// ============================================================================
// 车身和车轮共享一套材质。车轮有独立的顶点标记，右下象限的锦缎可逐车染色。
// ============================================================================
export function createSongCarriagePBRMaterial(srcMat, {
  timeUniform = null,
  isInstanced = true,
  hasTintZone = false,
  tintStrength = 0.76,
  wheelCenterY = 0.58,
  wheelCenterZ = -0.55,
  wheelRadius = 0.58,
  wheelMinX = 0.65,
  carriageKey = '',
} = {}) {
  const articulated = srcMat?.userData?.coachWheelMask === true;
  const srcMap = srcMat?.map || null;
  if (srcMap) {
    srcMap.colorSpace = THREE.SRGBColorSpace;
    srcMap.wrapS = THREE.RepeatWrapping;
    srcMap.wrapT = THREE.RepeatWrapping;
    srcMap.minFilter = THREE.LinearMipmapLinearFilter;
    srcMap.magFilter = THREE.LinearFilter;
  }
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const uWheelAngle = uniform(0.0);
  const uMoveAmp = uniform(0.0);
  // 6 款马车全场景严格共享 WGSL 管线（通过 materialReference 动态传轮轴尺寸与染色强度，告别 6×3=18 条重复管线编译！）
  const cacheKey = isInstanced
    ? (hasTintZone ? 'song-carriage-inst-t' : 'song-carriage-inst-n')
    : 'song-carriage-solo';

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    map: srcMap,
    normalMap: srcMat?.normalMap || null,
    normalScale: articulated ? new THREE.Vector2(.74,.74) : new THREE.Vector2(.60, .60),
    roughnessMap: srcMat?.roughnessMap || null,
    metalnessMap: srcMat?.metalnessMap || null,
    roughness: srcMat?.roughnessMap ? 1.0 : 0.68,
    metalness: srcMat?.metalnessMap ? 1.0 : 0.06,
    vertexColors: articulated,
    side: THREE.DoubleSide,
  });
  mat._wheelParams = new THREE.Vector4(wheelCenterY, wheelCenterZ, wheelRadius * 2.18, wheelMinX);
  mat._wheelMaxDZ = wheelRadius * 1.15;
  mat._tintStrength = tintStrength;
  mat.customProgramCacheKey = () => articulated ? cacheKey+'-joinery' : cacheKey;
  mat.userData.uWheelAngle = uWheelAngle;
  mat.userData.uMoveAmp = uMoveAmp;

  const refWheelParams = materialReference('_wheelParams', 'vec4');
  const refWheelMaxDZ = materialReference('_wheelMaxDZ', 'float');
  const wY = refWheelParams.x;
  const wZ = refWheelParams.y;
  const rig = isInstanced ? attribute('aVehAnim', 'vec4') : null;
  const roll = rig ? rig.w : uWheelAngle;
  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const orig = positionLocal;
    // The mask is constant over each triangle, including the interior
    // sidewall, axle collar and the projecting hub. Old external packs
    // without _WHEEL retain their bounds-based fallback.
    const rotating = articulated ? attribute('_wheel', 'float').greaterThan(.5)
      : abs(orig.x).greaterThan(refWheelParams.w)
        .and(orig.y.lessThan(refWheelParams.z))
        .and(abs(orig.z.sub(wZ)).lessThan(refWheelMaxDZ));
    If(rotating, () => {
      const dy = orig.y.sub(wY), dz = orig.z.sub(wZ);
      const cw = cos(roll), sw = sin(roll);
      p.y.assign(wY.add(dy.mul(cw)).sub(dz.mul(sw)));
      p.z.assign(wZ.add(dy.mul(sw)).add(dz.mul(cw)));
      if (articulated) {
        const n = normalLocal.toVar();
        normalLocal.assign(vec3(n.x,n.y.mul(cw).sub(n.z.mul(sw)),n.y.mul(sw).add(n.z.mul(cw))));
      }
    });
    // The new seat, deck, poles and shafts share a single rigid frame.
    if(!articulated) If(rotating.not().and(orig.y.greaterThan(wY.mul(.85))), () => {
      const motion = rig ? sin(uTime.mul(rig.y).add(rig.x).mul(2.0)).mul(.015).mul(clamp(rig.z.mul(5),0,1))
        : sin(uTime.mul(9.5)).mul(.014).mul(uMoveAmp);
      p.y.addAssign(motion);
    });
    return p;
  });

  if (srcMap && hasTintZone && isInstanced) {
    const refTintStr = materialReference('_tintStrength', 'float');
    mat.postDiffuseColorNode = (builder) => {
      const uvc = uv();
      const hasInstCol = Boolean(builder.object?.instanceColor);
      const safeInstCol = max(instanceColor.rgb, vec3(0.002));
      const rawTex = hasInstCol ? diffuseColor.rgb.div(safeInstCol) : diffuseColor.rgb;
      const canopyMask = step(0.5, uvc.x).mul(step(0.5, uvc.y));
      const targetTint = hasInstCol ? instanceColor.rgb : vec3(1.0, 1.0, 1.0);
      const lum = dot(rawTex, vec3(0.299, 0.587, 0.114));
      const brightness = articulated ? clamp(lum.mul(2.45),.067,.76) : clamp(lum.mul(1.28),.30,1.32);
      const tinted = mix(rawTex, targetTint.mul(brightness), articulated ? refTintStr.mul(.72) : refTintStr);
      return mix(rawTex, tinted, canopyMask);
    };
  } else if (srcMap && isInstanced) {
    // 绕过 super 默认全局 instanceColor 乘色，保持木栏货车等原木/鎏金原色纯净并 100% 共享 WGSL 管线！
    mat.postDiffuseColorNode = (builder) => (
      builder.object?.instanceColor
        ? diffuseColor.rgb.div(max(instanceColor.rgb, vec3(0.002)))
        : diffuseColor.rgb
    );
  }

  return mat;
}

let cachedCarriagePackPromise = null;

export function loadRealSongCarriagePack(manifestUrl = './assets/carriages/manifest.json') {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }
  if (cachedCarriagePackPromise) return cachedCarriagePackPromise;

  const gltfLoader = createSongGLTFLoader();
  coachBlocks(gltfLoader);
  // All six authored models reference the same files. Share both the
  // decoded images and their GPU texture wrappers across GLTF parsers.
  let joineryMaterial;
  gltfLoader.register(parser=>({
    name:'SongCoachSurfaces',
    loadMaterial(index) {
      if(!parser.json.materials[index]?.extras?.coachWheelMask)return null;
      return joineryMaterial??=parser.loadMaterial(index);
    },
  }));
  cachedCarriagePackPromise = waitForAsyncBootGate()
    .then(() => fetch(manifestUrl))
    .then(res => (res.ok ? res.json() : null))
    .then(async manifest => {
      if (!manifest?.carriages) return null;
      const result = {};
      const distance = manifest.distanceUrl ? await fetch(manifest.distanceUrl)
        .then(r=>r.ok ? r.arrayBuffer() : null)
        .then(buffer=>buffer && new Uint16Array(buffer))
        .catch(()=>null) : null;
      const entries = Object.entries(manifest.carriages);
      for (let ci = 0; ci < entries.length; ci += 1) {
        await waitForCrowdStream();
        const slice = entries.slice(ci, ci + 1);
        await Promise.all(slice.map(async ([key, cfg]) => {
          try {
            const gltf = await new Promise((resolve, reject) => {
              gltfLoader.load(cfg.url, resolve, undefined, reject);
            });
            if(!joineryMaterial)await downscaleMaterialTextures(gltf.scene, { beforeResize: waitForCrowdStream, mapMax: 512, normMax: 512, ormMax: 256 });
            let mesh = null;
            gltf.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
            if (!mesh?.geometry) return;
            const srcMaterial = mesh.material;
            if (srcMaterial?.map) srcMaterial.map.colorSpace = THREE.SRGBColorSpace;
            result[key] = {
              id: key,
              label: cfg.label || key,
              role: cfg.role || 'merchant',
              geometry: mesh.geometry,
              levels: carriageRanges(distance,cfg.distanceRanges,mesh.geometry),
              srcMaterial,
              hasTintZone: Boolean(cfg.hasTintZone),
              wheelCenterY: cfg.wheelCenterY ?? 0.58,
              wheelCenterZ: cfg.wheelCenterZ ?? -0.55,
              wheelRadius: cfg.wheelRadius ?? 0.58,
              wheelMinX: cfg.wheelMinX ?? 0.65,
              horseOffsetZ: cfg.horseOffsetZ ?? 1.78,
              shaftFrontZ: cfg.shaftFrontZ ?? 2.35,
            };
          } catch (err) {
            console.warn(`[song-carriage-pipeline] 加载 ${key} (${cfg.url}) 失败:`, err?.message || err);
          }
        }));
        await yieldMacro();
      }
      return Object.keys(result).length ? result : null;
    })
    .catch(() => null);

  return cachedCarriagePackPromise;
}

// A fresh WebGPU device is created on entering the capital. Both devices
// need their own examples of the skin, accessory and walking pipelines.
// Three drops a pipeline when its last owner is disposed. Detach after
// compilation and keep the tiny owners until the realm releases its device.
export function createStreetWarmup() {
  function pixel(bytes) {
    const map = new THREE.DataTexture(new Uint8Array(bytes), 1, 1, THREE.RGBAFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  }
  const color = pixel([255,255,255,255]);
  color.colorSpace = THREE.SRGBColorSpace;
  const normal = pixel([128,128,255,255]);
  const orm = pixel([255,192,0,255]);
  const group = createMorphPipelineWarmupGroup(color, normal, orm);
  function dispose() {
    group.removeFromParent();
    const resources = new Set([color,normal,orm]);
    group.traverse(o => {
      if (!o.isMesh) return;
      if (o.skeleton) resources.add(o.skeleton);
      if (o.walkCycle) resources.add(o.walkCycle);
      if (o.isInstancedMesh) resources.add(o);
      resources.add(o.geometry);
      if (Array.isArray(o.material)) o.material.forEach(m => resources.add(m));
      else resources.add(o.material);
    });
    for (const resource of resources) resource.dispose();
  }
  return { group, color, normal, dispose };
}

export function createMorphPipelineWarmupGroup(dummyTex, dummyNormTex, dummyORM = dummyNormTex) {
  const g = new THREE.Group();
  g.name = 'async-warmup-morph-carriages';

  // Match the live glTF types and dynamic instance streams. Three
  // includes these layouts, the joint count and the morph texture stride
  // in the shader or render pipeline, even for a three-vertex sample.
  const makeTriGeo = ({ withVehAttr=false, withColor=false, packedColor=false,
    morphFrames=0, padTo=0, morphNormals=false, withSkin=false, idx32=false } = {}) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    if (withColor) {
      geo.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    }
    if (packedColor) {
      geo.setAttribute('color',new THREE.Uint16BufferAttribute(new Uint16Array(12).fill(65535),4,true));
    }
    if (withVehAttr) {
      geo.setAttribute('_wheel', new THREE.Float32BufferAttribute([0,1,0],1));
      geo.setAttribute('aVehAnim', new THREE.InstancedBufferAttribute(new Float32Array(4),4).setUsage(THREE.DynamicDrawUsage));
    }
    if (withSkin) {
      geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(new Uint8Array(12),4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
    }
    geo.setIndex(idx32 ? new THREE.Uint32BufferAttribute([0, 1, 2], 1) : [0, 1, 2]);
    if (morphFrames > 0) {
      const mPos = [];
      for (let f = 0; f < morphFrames; f++) {
        mPos.push(new THREE.Float32BufferAttribute(new Float32Array(9), 3));
      }
      geo.morphAttributes.position = mPos;
      if (morphNormals) geo.morphAttributes.normal = mPos.map(a=>a.clone());
      geo.morphTargetsRelative = true;
    }
    if (padTo > 3) {
      padIndexedMorphGeometry(geo, padTo);
    }
    return geo;
  };

  const detail={map:dummyTex,normalMap:dummyNormTex,roughnessMap:dummyORM,metalnessMap:dummyORM};
  function instance(geo,mat,{tint=true,dynamicTint=false,receive=true,walker=false}={}){
    const mesh=walker?walkingCrowd(geo,mat,1):new THREE.InstancedMesh(geo,mat,1);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if(tint){
      mesh.setColorAt(0,new THREE.Color(0xffffff));
      if(dynamicTint)mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    const frames=geo.morphAttributes.position?.length;
    if(frames&&!mesh.walkCycle)mesh.setMorphAt(0,{morphTargetInfluences:new Array(frames).fill(0)});
    mesh.receiveShadow=receive;
    mesh.frustumCulled=false;
    g.add(mesh);
  }
  for(const hasTintZone of [true,false]){
    const coach=createSongCarriagePBRMaterial({...detail,userData:{coachWheelMask:true}},{hasTintZone});
    instance(makeTriGeo({withVehAttr:true,withColor:true,idx32:true}),coach);
  }
  instance(makeTriGeo({packedColor:true,morphFrames:10,morphNormals:true,padTo:4096}),
    createSongHumanPBRMaterial(detail,{isInstancedMorph:true}),{dynamicTint:true,walker:true});
  instance(makeTriGeo({withColor:true}),createSongHumanPBRMaterial(detail,{isStaticInstanced:true}),
    {dynamicTint:true});
  const feather={bumpMap:dummyTex,doubleSide:true,vertexColors:true};
  instance(makeTriGeo({withColor:true,morphFrames:12,morphNormals:true,padTo:512}),
    createMorphInstancedPBRMaterial(feather),{tint:false,receive:false});
  instance(makeTriGeo({withColor:true,morphFrames:15,morphNormals:true,padTo:1024}),
    createMorphInstancedPBRMaterial({bumpMap:dummyTex}));
  // Fox has an unindexed skin. Only indexed quadrupeds can share a
  // padded width without adding faces to their draw range.
  const fox=makeTriGeo({morphFrames:10,padTo:1728});
  fox.setIndex(null);
  instance(fox,createMorphInstancedPBRMaterial({textureMap:dummyTex,bumpMap:dummyNormTex}));
  instance(makeTriGeo({morphFrames:10,padTo:2048}),
    createMorphInstancedPBRMaterial({textureMap:dummyTex,normalMap:dummyNormTex,roughnessMap:dummyORM}));

  const addSkinnedStub = (boneCount, mat, geoOpts = {}) => {
    const bones = [];
    const skGroup = new THREE.Group();
    for (let b = 0; b < boneCount; b++) {
      const bone = new THREE.Bone();
      bones.push(bone);
      skGroup.add(bone);
    }
    const skMesh = new THREE.SkinnedMesh(makeTriGeo({ withSkin: true, ...geoOpts }), mat);
    skMesh.add(skGroup);
    skMesh.bind(new THREE.Skeleton(bones));
    skMesh.castShadow = false;
    skMesh.receiveShadow = true;
    skMesh.frustumCulled = false;
    g.add(skMesh);
  };

  const cSkMat = new THREE.MeshStandardMaterial({
    map: dummyTex,
    normalMap: dummyNormTex,
    roughnessMap: dummyTex,
    metalnessMap: dummyTex,
    side: THREE.DoubleSide,
  });
  cSkMat.customProgramCacheKey = () => 'creature-skinned-pbr-11112';
  addSkinnedStub(40, cSkMat);

  const hSkMat=createSongHumanPBRMaterial(detail);
  addSkinnedStub(20,hSkMat,{withColor:true});
  addSkinnedStub(20,hSkMat,{packedColor:true});
  addSkinnedStub(25,hSkMat,{packedColor:true});
  g.add(createParametricAccessoryWarmupGroup());

  return g;
}
