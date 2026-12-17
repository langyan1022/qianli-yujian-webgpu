import * as THREE from 'three/webgpu';
import { hingeGate, layFlagstones } from './world/yard-entrance.js';
import { layWorkCourt } from './world/work-court.js';
import { storeRice } from './world/rice-ricks.js';
import {layFieldstone} from './world/fieldstone.js';

const TAU = Math.PI * 2;
const hash = (a, b = 0) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// 共享高频点景基础几何体（平滑细分圆岩/冠丛，彻底告别生硬十二面体棱角）
const SHARED_DODECA = new THREE.IcosahedronGeometry(1, 1);
SHARED_DODECA.userData.shared = true;
const SHARED_DISC_11 = new THREE.CylinderGeometry(1, 1.06, 1, 11);
SHARED_DISC_11.userData.shared = true;
const SHARED_JAR_8 = new THREE.CylinderGeometry(1, 0.78, 1, 8);
SHARED_JAR_8.userData.shared = true;
const SHARED_MILL_10 = new THREE.CylinderGeometry(1, 1, 1, 10);
SHARED_MILL_10.userData.shared = true;

// 生成高精细度北宋乡野茅草茎秆纹理与版筑夯土泥墙肌理贴图（彻底告别单色塑料片！）
export function createHomesteadTextures() {
  const size = 256;

  // 1. 纵向密排芦茅草束纹理 + 凹凸贴图（呈现真实草茎沟槽、压篾横痕、日晒金黄与檐口风化灰褐渐变）
  const thatchData = new Uint8Array(size * size * 4);
  const thatchBumpData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const courseBand = (v * 3.0) % 1.0;
    // 每层叠草底缘深暗阴影带与横向竹篾压痕
    const courseShadow = courseBand > 0.86 ? 0.72 : courseBand < 0.08 ? 0.86 : 1.0;
    const tieLine = Math.abs(courseBand - 0.32) < 0.022 ? 0.78 : 1.0;
    const eaveWeather = 1.0 - 0.18 * Math.pow(v, 2.2);

    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      // 多频纵向草茎束纹理（粗草把 + 细茅草丝 + 自然微弯抖动）
      const jitter = Math.sin(v * TAU * 2.0 + u * TAU * 5.0) * 0.012;
      const uShift = u + jitter;
      const stalkFine = 0.5 + 0.5 * Math.sin(uShift * TAU * 64.0 + hash(Math.floor(uShift * 64), 3) * 4.0);
      const stalkMid = 0.5 + 0.5 * Math.sin(uShift * TAU * 22.0 + 1.3);
      const bundle = 0.5 + 0.5 * Math.cos(uShift * TAU * 8.0 - 0.7);
      const speck = hash(x * 1.7 + y * 0.3, y * 1.3);
      const mossPatch = Math.max(0, Math.sin(u * TAU * 3.0 + 0.8) * Math.cos(v * TAU * 2.0 + 1.1));

      const fiber = 0.62 + stalkFine * 0.24 + stalkMid * 0.14 + bundle * 0.10 + (speck - 0.5) * 0.10;
      const shade = THREE.MathUtils.clamp(fiber * courseShadow * tieLine * eaveWeather, 0.38, 1.18);

      // 自然草色微差：金黄干草、灰褐陈草与点滴青苔烟熏色交织
      const r = THREE.MathUtils.clamp((238 * shade - mossPatch * 22), 55, 255);
      const g = THREE.MathUtils.clamp((226 * shade - mossPatch * 6), 52, 250);
      const b = THREE.MathUtils.clamp((192 * shade - mossPatch * 24), 38, 225);

      const idx = (y * size + x) * 4;
      thatchData[idx] = r;
      thatchData[idx + 1] = g;
      thatchData[idx + 2] = b;
      thatchData[idx + 3] = 255;

      const bumpVal = THREE.MathUtils.clamp(
        Math.round((stalkFine * 0.55 + stalkMid * 0.28 + bundle * 0.17) * courseShadow * 255),
        0,
        255,
      );
      thatchBumpData[idx] = bumpVal;
      thatchBumpData[idx + 1] = bumpVal;
      thatchBumpData[idx + 2] = bumpVal;
      thatchBumpData[idx + 3] = 255;
    }
  }

  const makeTex = (arr, srgb = true, repX = 1, repY = 1) => {
    const tex = new THREE.DataTexture(arr, size, size, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.set(repX, repY);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  };

  // 2. 版筑夯土泥巴墙纹理（横向夯筑层纹 + 黄泥斑驳色差 + 掺杂碎草筋白星点 + 墙根返潮深色）
  const mudData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const liftLayer = 0.92 + 0.08 * Math.sin(v * TAU * 9.0 + Math.sin(v * TAU * 2.0) * 0.6);
    const dampFoot = v < 0.18 ? THREE.MathUtils.lerp(0.76, 1.0, v / 0.18) : 1.0;
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const mottle = 0.88 + 0.12 * Math.sin(u * TAU * 4.0 + v * TAU * 3.0) * Math.cos(u * TAU * 7.0 - v * TAU * 5.0);
      const grit = (hash(x, y) - 0.5) * 0.14;
      // 泥墙中若隐若现的金色碎麦秸草筋
      const chaff = hash(Math.floor(x * 0.5), Math.floor(y * 0.8)) > 0.94 ? 0.13 : 0;
      const lum = THREE.MathUtils.clamp(liftLayer * dampFoot * mottle + grit + chaff, 0.52, 1.15);
      const idx = (y * size + x) * 4;
      mudData[idx] = THREE.MathUtils.clamp(242 * lum, 70, 255);
      mudData[idx + 1] = THREE.MathUtils.clamp(232 * lum, 65, 250);
      mudData[idx + 2] = THREE.MathUtils.clamp(206 * (lum - chaff * 0.35), 50, 235);
      mudData[idx + 3] = 255;
    }
  }

  return {
    thatchMap: makeTex(thatchData, true, 4, 2),
    thatchBump: makeTex(thatchBumpData, false, 4, 2),
    mudMap: makeTex(mudData, true, 2, 2),
  };
}

// 构建真实北宋乡野方正直檐茅草屋顶：支持「人字两坡悬山草顶 (gable)」「宋画歇山山花四坡草顶 (hip-gable)」「方正四阿折脊草顶 (hip)」与「斜披草蓬 (shed)」
// 彻底摒弃圆角矩形面包帽，做到坡面分明、直檐折脊、博风山花与横排叠草层次清晰！
export function buildAuthenticThatchRoof(
  parent,
  width,
  depth,
  height,
  position,
  mats,
  material,
  helpers,
  gableMaterial = null,
  options = {},
) {
  const { mesh, beam, box } = helpers;
  const group = new THREE.Group();
  group.position.set(...position);
  parent.add(group);

  const timberMat = mats.timber ?? mats.wood;
  const darkWoodMat = mats.darkWood ?? timberMat;
  const bambooMat = mats.reed ?? mats.woodLight ?? timberMat;
  const altMat = (material === mats.thatch && mats.thatchDark) ? mats.thatchDark : mats.thatch;
  const darkThatch = mats.thatchDark ?? material;

  // 茅草屋山墙山花绝不使用死板白灰墙或青石块，自动归入夯土黄泥或竹篾编壁
  const resolvedGableMat = (
    gableMaterial &&
    gableMaterial !== mats.wall &&
    gableMaterial !== mats.rock &&
    gableMaterial !== mats.slate
  )
    ? gableMaterial
    : (mats.wattleWall ?? mats.mudWall ?? timberMat);

  const seedVal = Math.abs(position[0] * 1.37 + position[2] * 0.83 + width * 7.1 + depth * 3.7);
  const stylePick = hash(Math.round(seedVal * 10), Math.round((width + depth) * 10));

  let style = options.style;
  if (!style) {
    if (height < 0.40) style = 'shed-front';
    else if (depth > width * 1.42 && height < 0.65) style = 'shed-side';
    else if (height < 0.58) style = 'gable';
    else if (stylePick < 0.52) style = 'gable';
    else if (stylePick < 0.84) style = 'hip-gable';
    else style = 'hip';
  }
  group.userData.thatchStyle=style;

  // 通用：沿任意四边形坡面 [topL -> topR] 至 [botL -> botR] 构建带厚草阶梯断口的平直/微曲叠压草坡（四坡独立法线，棱线分明！）
  const addQuadThatchCourse = (topL, topR, botL, botR, stepThick, tierMat, uScale = 4.0, segU = 10, segV = 3) => {
    const pos = [], uvs = [], idx = [];
    const cols = segU + 1;
    for (let iv = 0; iv <= segV; iv++) {
      const tv = iv / segV;
      // 宋式茅顶顺坡微举折（中腰微凹 3~4cm，绝不鼓成圆球面包）
      const dish = -0.038 * Math.sin(tv * Math.PI);
      const lX = THREE.MathUtils.lerp(topL[0], botL[0], tv);
      const lY = THREE.MathUtils.lerp(topL[1], botL[1], tv) + dish;
      const lZ = THREE.MathUtils.lerp(topL[2], botL[2], tv);
      const rX = THREE.MathUtils.lerp(topR[0], botR[0], tv);
      const rY = THREE.MathUtils.lerp(topR[1], botR[1], tv) + dish;
      const rZ = THREE.MathUtils.lerp(topR[2], botR[2], tv);
      for (let iu = 0; iu <= segU; iu++) {
        const tu = iu / segU;
        const ripple = (hash(iu * 3 + Math.round(seedVal), iv + 5) - 0.5) * 0.018 * tv;
        pos.push(
          THREE.MathUtils.lerp(lX, rX, tu),
          THREE.MathUtils.lerp(lY, rY, tu) + ripple,
          THREE.MathUtils.lerp(lZ, rZ, tu),
        );
        uvs.push(tu * uScale, tv * 1.25);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * cols + iu, b = a + 1, c = a + cols, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    // 下沿平直参差厚草把断口立面 + 内收封底（形成真实横排捆扎茅草阶梯厚度阴影）
    const rimTop = segV * cols;
    const rimBot = pos.length / 3;
    for (let iu = 0; iu <= segU; iu++) {
      const tu = iu / segU;
      const bx = THREE.MathUtils.lerp(botL[0], botR[0], tu);
      const by = THREE.MathUtils.lerp(botL[1], botR[1], tu);
      const bz = THREE.MathUtils.lerp(botL[2], botR[2], tu);
      const ix = THREE.MathUtils.lerp(THREE.MathUtils.lerp(botL[0], topL[0], 0.16), THREE.MathUtils.lerp(botR[0], topR[0], 0.16), tu);
      const iy = THREE.MathUtils.lerp(THREE.MathUtils.lerp(botL[1], topL[1], 0.16), THREE.MathUtils.lerp(botR[1], topR[1], 0.16), tu);
      const iz = THREE.MathUtils.lerp(THREE.MathUtils.lerp(botL[2], topL[2], 0.16), THREE.MathUtils.lerp(botR[2], topR[2], 0.16), tu);
      const jag = (hash(iu * 7, Math.round(stepThick * 100)) - 0.5) * 0.032;
      pos.push(bx, by - stepThick + jag, bz);
      uvs.push(tu * uScale, 1.42);
      pos.push(ix, iy - stepThick * 0.65, iz);
      uvs.push(tu * uScale, 1.25);
    }
    for (let iu = 0; iu < segU; iu++) {
      const t0 = rimTop + iu, t1 = t0 + 1;
      const b0 = rimBot + iu * 2, b1 = b0 + 2;
      const u0 = b0 + 1, u1 = b1 + 1;
      idx.push(t0, b0, t1, t1, b0, b1);
      idx.push(b0, u0, b1, b1, u0, u1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    mesh(group, g, tierMat);
  };

  // 通用：沿直线檐口 [p0 -> p1] 添加参差散穗垂草边（保持屋檐整体平直方正，细节松散自然）
  const addStraightEaveFringe = (p0, p1, outDirX, outDirZ, segs = 18) => {
    const fPos = [], fUv = [], fIdx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ex = THREE.MathUtils.lerp(p0[0], p1[0], t);
      const ey = THREE.MathUtils.lerp(p0[1], p1[1], t);
      const ez = THREE.MathUtils.lerp(p0[2], p1[2], t);
      const drop = 0.08 + hash(i * 5, Math.round(seedVal)) * 0.11 + (i % 2 === 0 ? 0.04 : -0.015);
      const flare = 0.05 + hash(i * 11, 7) * 0.04;
      fPos.push(ex, ey - 0.08, ez);
      fUv.push(t * 4.0, 0.84);
      fPos.push(ex + outDirX * flare, ey - 0.12 - drop, ez + outDirZ * flare);
      fUv.push(t * 4.0, 1.0);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      fIdx.push(a, b, c, c, b, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(fUv, 2));
    g.setIndex(fIdx);
    g.computeVertexNormals();
    mesh(group, g, darkThatch);
  };

  // 通用：沿 X 轴绘制笔直微生起的「黄泥芦束正脊 + 剪刀叉骑脊压木/竹篾箍」
  const addStraightMainRidgeX = (ridgeHalfX, topY) => {
    const rSegs = 6;
    for (let k = 0; k < rSegs; k++) {
      const t0 = k / rSegs, t1 = (k + 1) / rSegs;
      const x0 = THREE.MathUtils.lerp(-ridgeHalfX - 0.08, ridgeHalfX + 0.08, t0);
      const x1 = THREE.MathUtils.lerp(-ridgeHalfX - 0.08, ridgeHalfX + 0.08, t1);
      // 宋式正脊微生起：中段平实、两端微昂 4cm
      const lift0 = Math.pow(Math.abs(t0 * 2 - 1), 2.2) * 0.045;
      const lift1 = Math.pow(Math.abs(t1 * 2 - 1), 2.2) * 0.045;
      beam(group, [x0, topY + 0.11 + lift0, 0], [x1, topY + 0.11 + lift1, 0], 0.125, darkThatch, 7);
    }
    const crossCount = Math.max(3, Math.round((ridgeHalfX * 2) / 1.05));
    for (let c = 0; c <= crossCount; c++) {
      const cx = THREE.MathUtils.lerp(-ridgeHalfX * 0.88, ridgeHalfX * 0.88, c / crossCount);
      beam(group, [cx, topY - 0.10, -0.34], [cx, topY + 0.24, 0.10], 0.024, bambooMat, 5);
      beam(group, [cx, topY - 0.10, 0.34], [cx, topY + 0.24, -0.10], 0.024, bambooMat, 5);
    }
  };

  // 通用：绘制三角形人字山墙/歇山山花立面 + 竖向竹木穿斗骨筋 + 悬山博风板 + 挑出檩头
  const addTriangularGableFace = (gx, signX, baseHalfZ, baseY, apexY, bargeHalfZ, fillMat, isVent = false) => {
    // 三角山花封壁（正反双面朝外）
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      gx, baseY, -baseHalfZ,
      gx, baseY, baseHalfZ,
      gx, apexY, 0,
    ], 3));
    gGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 1, 1.5], 2));
    gGeo.setIndex(signX > 0 ? [0, 2, 1] : [0, 1, 2]);
    gGeo.computeVertexNormals();
    mesh(group, gGeo, fillMat);

    // 山花立面竖向木/竹骨立柱与横系梁（打破大三角平板，歇山山花加密作透风竹栅）
    const studStep = isVent ? 0.28 : 0.62;
    const maxStudZ = baseHalfZ * 0.84;
    for (let sz = -maxStudZ; sz <= maxStudZ + 0.001; sz += studStep) {
      const frac = Math.max(0.08, 1 - Math.abs(sz) / Math.max(0.1, baseHalfZ));
      const topStudY = THREE.MathUtils.lerp(baseY, apexY, frac);
      beam(
        group,
        [gx + signX * 0.025, baseY + 0.02, sz],
        [gx + signX * 0.025, topStudY - 0.02, sz],
        isVent ? 0.020 : 0.032,
        isVent ? bambooMat : darkWoodMat,
        5,
      );
    }
    beam(group, [gx + signX * 0.03, baseY + 0.03, -baseHalfZ], [gx + signX * 0.03, baseY + 0.03, baseHalfZ], 0.042, darkWoodMat, 5);

    // 外挑悬山/歇山斜向原木博风板 + 脊端悬鱼木楔 + 三道挑出圆木檩头
    const bx = gx + signX * (isVent ? 0.16 : 0.34);
    beam(group, [bx, apexY + 0.06, 0], [bx, baseY - 0.06, -bargeHalfZ], 0.044, darkWoodMat, 5);
    beam(group, [bx, apexY + 0.06, 0], [bx, baseY - 0.06, bargeHalfZ], 0.044, darkWoodMat, 5);
    beam(group, [bx + signX * 0.02, apexY + 0.02, 0], [bx + signX * 0.02, apexY - Math.min(0.38, (apexY - baseY) * 0.42), 0], 0.032, timberMat, 5);
    // 脊檩与两侧中檩出际圆木头
    beam(group, [gx - signX * 0.10, apexY - 0.08, 0], [bx + signX * 0.08, apexY - 0.08, 0], 0.048, timberMat, 6);
    if (!isVent && baseHalfZ > 0.85) {
      const midZ = baseHalfZ * 0.52;
      const midY = (baseY + apexY) * 0.50;
      beam(group, [gx - signX * 0.08, midY, -midZ], [bx + signX * 0.06, midY, -midZ], 0.040, timberMat, 6);
      beam(group, [gx - signX * 0.08, midY, midZ], [bx + signX * 0.06, midY, midZ], 0.040, timberMat, 6);
    }
  };

  if (style === 'shed-front') {
    // 门前单坡斜支茅草蓬（方正平直挑檐，由墙面 -Z 向立柱 +Z 倾斜披落）
    const hw = width * 0.5 + 0.06;
    const zBack = -depth * 0.5;
    const zFront = depth * 0.5 + 0.10;
    const yBack = height * 0.85;
    const yFront = -0.10;
    addQuadThatchCourse([-hw, yBack, zBack], [hw, yBack, zBack], [-hw, (yBack + yFront) * 0.52 + 0.04, (zBack + zFront) * 0.5], [hw, (yBack + yFront) * 0.52 + 0.04, (zBack + zFront) * 0.5], 0.09, altMat, 2.4, 6, 2);
    addQuadThatchCourse([-hw, (yBack + yFront) * 0.56, (zBack + zFront) * 0.44], [hw, (yBack + yFront) * 0.56, (zBack + zFront) * 0.44], [-hw, yFront, zFront], [hw, yFront, zFront], 0.11, material, 2.4, 6, 2);
    addStraightEaveFringe([-hw, yFront, zFront], [hw, yFront, zFront], 0, 1, 10);
    for (let r = 0; r < 5; r++) {
      const rx = ((r / 4) - 0.5) * (width * 0.86);
      beam(group, [rx, yBack - 0.04, zBack], [rx, yFront - 0.05, zFront], 0.022, bambooMat, 5);
    }
    return group;
  }

  if (style === 'shed-side') {
    // 偏厦柴棚顺坡矩形茅草披顶（方正四角，两重叠草）
    const xIn = -width * 0.5 - 0.05, xOut = width * 0.5 + 0.12;
    const hz = depth * 0.5 + 0.08;
    const yIn = height * 0.65, yOut = -0.06;
    const xMid = (xIn + xOut) * 0.52, yMid = (yIn + yOut) * 0.52 + 0.05;
    addQuadThatchCourse([xIn, yIn, hz], [xIn, yIn, -hz], [xMid, yMid, hz], [xMid, yMid, -hz], 0.10, altMat, 3.2, 8, 2);
    addQuadThatchCourse([xIn * 0.35 + xOut * 0.65 - (xOut - xIn) * 0.25, yMid, hz], [xIn * 0.35 + xOut * 0.65 - (xOut - xIn) * 0.25, yMid, -hz], [xOut, yOut, hz], [xOut, yOut, -hz], 0.12, material, 3.2, 8, 2);
    addStraightEaveFringe([xOut, yOut, hz], [xOut, yOut, -hz], 1, 0, 14);
    for (let r = 0; r < 6; r++) {
      const rz = ((r / 5) - 0.5) * (depth * 0.88);
      beam(group, [xIn, yIn - 0.05, rz], [xOut, yOut - 0.05, rz], 0.024, timberMat, 5);
    }
    return group;
  }

  const halfW = width * 0.5 + 0.08;
  const halfD = depth * 0.5 + 0.18;
  const eaveY = -0.10;

  if (style === 'gable') {
    // ── 形制一：北宋乡野「人字两坡悬山叠草顶」（横向长正脊 + 前后两坡三重平直叠草 + 人字黄泥/竹编山墙博风板）──
    const gableX = Math.max(0.55, halfW - (width > 3.2 ? 0.52 : 0.22));
    const wallHalfZ = Math.max(0.42, halfD - (depth > 2.5 ? 0.66 : 0.22));

    for (const sideX of [-1, 1]) {
      addTriangularGableFace(
        sideX * gableX,
        sideX,
        wallHalfZ,
        -0.08,
        height + 0.02,
        halfD - 0.06,
        resolvedGableMat,
        false,
      );
    }

    // 前后两坡各铺三层水平叠压厚茅草阶（s: 0.58->1.00, 0.25->0.63, 0.0->0.30）
    const tiers = [
      { s0: 0.58, s1: 1.00, lift: 0.00, thick: 0.16, mat: material },
      { s0: 0.25, s1: 0.63, lift: 0.065, thick: 0.13, mat: material },
      { s0: 0.00, s1: 0.30, lift: 0.125, thick: 0.10, mat: altMat },
    ];
    for (const sideZ of [-1, 1]) {
      for (const t of tiers) {
        const z0 = sideZ * halfD * t.s0, z1 = sideZ * halfD * t.s1;
        const y0 = THREE.MathUtils.lerp(height, eaveY, t.s0) + t.lift;
        const y1 = THREE.MathUtils.lerp(height, eaveY, t.s1) + t.lift;
        const topL = sideZ > 0 ? [-halfW, y0, z0] : [halfW, y0, z0];
        const topR = sideZ > 0 ? [halfW, y0, z0] : [-halfW, y0, z0];
        const botL = sideZ > 0 ? [-halfW, y1, z1] : [halfW, y1, z1];
        const botR = sideZ > 0 ? [halfW, y1, z1] : [-halfW, y1, z1];
        addQuadThatchCourse(topL, topR, botL, botR, t.thick, t.mat, Math.max(2.5, width * 0.85), 10, 3);
      }
      const fL = sideZ > 0 ? [-halfW, eaveY, sideZ * halfD] : [halfW, eaveY, sideZ * halfD];
      const fR = sideZ > 0 ? [halfW, eaveY, sideZ * halfD] : [-halfW, eaveY, sideZ * halfD];
      addStraightEaveFringe(fL, fR, 0, sideZ, Math.max(12, Math.round(width * 3.2)));

      // 前后直檐下成排探出的圆木/毛竹椽子头
      const rafters = Math.max(5, Math.round(width * 1.5));
      for (let r = 0; r < rafters; r++) {
        const rx = ((r / (rafters - 1)) - 0.5) * (width * 0.88);
        beam(group, [rx, 0.04, sideZ * (halfD * 0.72)], [rx, eaveY - 0.08, sideZ * (halfD + 0.02)], 0.026, timberMat, 5);
      }
    }

    addStraightMainRidgeX(halfW, height);
    return group;
  }

  if (style === 'hip-gable') {
    // ── 形制二：宋画草堂「歇山式透风竹编山花茅草顶」（下圈方正四坡直檐折脊 + 上部左右透风竹编三角山花博风）──
    const ridgeHalfX = halfW * 0.52;
    const breakS = 0.44;
    const breakZ = halfD * breakS;
    const breakY = THREE.MathUtils.lerp(height, eaveY, breakS);

    // 上部左右歇山透风竹栅山花与博风板
    for (const sideX of [-1, 1]) {
      addTriangularGableFace(
        sideX * (ridgeHalfX - 0.06),
        sideX,
        breakZ,
        breakY - 0.04,
        height + 0.04,
        breakZ + 0.14,
        darkWoodMat,
        true,
      );
    }

    // 前后主坡：上段矩形披草 + 下段四角平直展开梯形披草（绝无圆角！）
    for (const sideZ of [-1, 1]) {
      // 上两阶（歇山脊至山花腰线）
      const uMidZ = sideZ * breakZ * 0.52, uMidY = THREE.MathUtils.lerp(height, breakY, 0.52);
      const order = (l, r) => (sideZ > 0 ? [l, r] : [r, l]);
      addQuadThatchCourse(
        ...order([-ridgeHalfX - 0.10, uMidY + 0.06, uMidZ * 0.88], [ridgeHalfX + 0.10, uMidY + 0.06, uMidZ * 0.88]),
        ...order([-ridgeHalfX - 0.14, breakY + 0.05, sideZ * breakZ], [ridgeHalfX + 0.14, breakY + 0.05, sideZ * breakZ]),
        0.12,
        material,
        3.2,
        8,
        2,
      );
      addQuadThatchCourse(
        ...order([-ridgeHalfX - 0.08, height + 0.10, 0], [ridgeHalfX + 0.08, height + 0.10, 0]),
        ...order([-ridgeHalfX - 0.10, uMidY + 0.11, uMidZ], [ridgeHalfX + 0.10, uMidY + 0.11, uMidZ]),
        0.10,
        altMat,
        3.0,
        8,
        2,
      );

      // 下两阶梯形广檐（由 ±ridgeHalfX 直线斜切展开至 ±halfW 直角檐角）
      const lMidX = THREE.MathUtils.lerp(ridgeHalfX, halfW, 0.52);
      const lMidZ = sideZ * THREE.MathUtils.lerp(breakZ, halfD, 0.52);
      const lMidY = THREE.MathUtils.lerp(breakY, eaveY, 0.52);
      addQuadThatchCourse(
        ...order([-lMidX, lMidY + 0.02, lMidZ * 0.96], [lMidX, lMidY + 0.02, lMidZ * 0.96]),
        ...order([-halfW, eaveY, sideZ * halfD], [halfW, eaveY, sideZ * halfD]),
        0.16,
        material,
        4.4,
        10,
        3,
      );
      addQuadThatchCourse(
        ...order([-ridgeHalfX, breakY + 0.02, sideZ * breakZ * 0.95], [ridgeHalfX, breakY + 0.02, sideZ * breakZ * 0.95]),
        ...order([-lMidX, lMidY + 0.06, lMidZ], [lMidX, lMidY + 0.06, lMidZ]),
        0.13,
        material,
        3.8,
        9,
        2,
      );

      addStraightEaveFringe(
        ...(sideZ > 0 ? [[-halfW, eaveY, halfD], [halfW, eaveY, halfD]] : [[halfW, eaveY, -halfD], [-halfW, eaveY, -halfD]]),
        0,
        sideZ,
        16,
      );
    }

    // 左右两侧披厦梯形草坡（由歇山山花底沿直线斜落至左右直檐）
    for (const sideX of [-1, 1]) {
      const orderX = (a, b) => (sideX > 0 ? [a, b] : [b, a]);
      const mX = sideX * THREE.MathUtils.lerp(ridgeHalfX, halfW, 0.52);
      const mZ = THREE.MathUtils.lerp(breakZ, halfD, 0.52);
      const mY = THREE.MathUtils.lerp(breakY, eaveY, 0.52);
      addQuadThatchCourse(
        ...orderX([mX * 0.96, mY + 0.02, mZ], [mX * 0.96, mY + 0.02, -mZ]),
        ...orderX([sideX * halfW, eaveY, halfD], [sideX * halfW, eaveY, -halfD]),
        0.16,
        material,
        3.6,
        8,
        3,
      );
      addQuadThatchCourse(
        ...orderX([sideX * ridgeHalfX, breakY + 0.01, breakZ], [sideX * ridgeHalfX, breakY + 0.01, -breakZ]),
        ...orderX([mX, mY + 0.06, mZ], [mX, mY + 0.06, -mZ]),
        0.12,
        altMat,
        3.0,
        7,
        2,
      );
      addStraightEaveFringe(
        ...(sideX > 0 ? [[halfW, eaveY, halfD], [halfW, eaveY, -halfD]] : [[-halfW, eaveY, -halfD], [-halfW, eaveY, halfD]]),
        sideX,
        0,
        14,
      );

      // 四角笔直斜戗脊压草束（强化四角 90° 方正折脊线条！）
      for (const sideZ of [-1, 1]) {
        beam(
          group,
          [sideX * ridgeHalfX, breakY + 0.05, sideZ * breakZ],
          [sideX * halfW, eaveY + 0.02, sideZ * halfD],
          0.072,
          darkThatch,
          6,
        );
      }
    }

    // 前后檐下成排圆椽头
    const rafters = Math.max(5, Math.round(width * 1.4));
    for (const sideZ of [-1, 1]) {
      for (let r = 0; r < rafters; r++) {
        const rx = ((r / (rafters - 1)) - 0.5) * (width * 0.86);
        beam(group, [rx, 0.04, sideZ * (halfD * 0.74)], [rx, eaveY - 0.08, sideZ * (halfD + 0.02)], 0.026, timberMat, 5);
      }
    }
    addStraightMainRidgeX(ridgeHalfX, height);
    return group;
  }

  // ── 形制三：方正四坡折脊庑殿茅草顶（四面平直矩形屋檐 + 四道分明斜脊，专配敞轩方亭与四阿草舍）──
  const ridgeHalfX = Math.max(0.24, halfW - halfD * 0.72);
  const hipTiers = [
    { s0: 0.58, s1: 1.00, lift: 0.00, thick: 0.16, mat: material },
    { s0: 0.25, s1: 0.63, lift: 0.06, thick: 0.13, mat: material },
    { s0: 0.00, s1: 0.30, lift: 0.12, thick: 0.10, mat: altMat },
  ];

  for (const sideZ of [-1, 1]) {
    const order = (l, r) => (sideZ > 0 ? [l, r] : [r, l]);
    for (const t of hipTiers) {
      const x0 = THREE.MathUtils.lerp(ridgeHalfX, halfW, t.s0);
      const x1 = THREE.MathUtils.lerp(ridgeHalfX, halfW, t.s1);
      const z0 = sideZ * halfD * t.s0, z1 = sideZ * halfD * t.s1;
      const y0 = THREE.MathUtils.lerp(height, eaveY, t.s0) + t.lift;
      const y1 = THREE.MathUtils.lerp(height, eaveY, t.s1) + t.lift;
      addQuadThatchCourse(...order([-x0, y0, z0], [x0, y0, z0]), ...order([-x1, y1, z1], [x1, y1, z1]), t.thick, t.mat, 4.0, 9, 2);
    }
    addStraightEaveFringe(
      ...(sideZ > 0 ? [[-halfW, eaveY, halfD], [halfW, eaveY, halfD]] : [[halfW, eaveY, -halfD], [-halfW, eaveY, -halfD]]),
      0,
      sideZ,
      14,
    );
  }

  for (const sideX of [-1, 1]) {
    const orderX = (a, b) => (sideX > 0 ? [a, b] : [b, a]);
    for (const t of hipTiers) {
      const x0 = sideX * THREE.MathUtils.lerp(ridgeHalfX, halfW, t.s0);
      const x1 = sideX * THREE.MathUtils.lerp(ridgeHalfX, halfW, t.s1);
      const z0 = halfD * Math.max(0.02, t.s0), z1 = halfD * t.s1;
      const y0 = THREE.MathUtils.lerp(height, eaveY, t.s0) + t.lift;
      const y1 = THREE.MathUtils.lerp(height, eaveY, t.s1) + t.lift;
      addQuadThatchCourse(...orderX([x0, y0, z0], [x0, y0, -z0]), ...orderX([x1, y1, z1], [x1, y1, -z1]), t.thick, t.mat, 3.2, 7, 2);
    }
    addStraightEaveFringe(
      ...(sideX > 0 ? [[halfW, eaveY, halfD], [halfW, eaveY, -halfD]] : [[-halfW, eaveY, -halfD], [-halfW, eaveY, halfD]]),
      sideX,
      0,
      12,
    );
    for (const sideZ of [-1, 1]) {
      beam(group, [sideX * ridgeHalfX, height + 0.08, 0], [sideX * halfW, eaveY + 0.02, sideZ * halfD], 0.068, darkThatch, 6);
    }
  }

  addStraightMainRidgeX(ridgeHalfX, height);
  return group;
}

// 构建真实农家四层束腰叠草圆垛（取代旧版圆柱+圆锥玩具蘑菇！）
export function buildAuthenticHaystack(parent, hx, hg, hz, hs, mats, helpers) {
  const { mesh, beam } = helpers;
  const grp = new THREE.Group();
  grp.position.set(hx, hg, hz);
  parent.add(grp);

  const timberMat = mats.timber ?? mats.wood;
  // 略微倾斜的中心原木垛心杆
  beam(grp, [0, -0.08, 0], [0.06 * hs, 2.75 * hs, -0.04 * hs], 0.052 * hs, timberMat, 6);

  // 四层由窄渐鼓再收顶的不规则草捆叠层 + 草帽尖顶
  const tiers = [
    { y0: 0.0, y1: 0.52, r0: 0.88, r1: 1.12, mat: mats.thatchDark ?? mats.thatch },
    { y0: 0.46, y1: 1.08, r0: 1.16, r1: 1.24, mat: mats.thatch },
    { y0: 1.00, y1: 1.62, r0: 1.22, r1: 0.96, mat: mats.thatch },
    { y0: 1.54, y1: 2.18, r0: 0.98, r1: 0.34, mat: mats.thatchDark ?? mats.thatch },
  ];

  tiers.forEach((t, tIdx) => {
    const segs = 16;
    const pos = [], uvs = [], idx = [];
    for (let row = 0; row <= 2; row++) {
      const tr = row / 2;
      const y = THREE.MathUtils.lerp(t.y0, t.y1, tr) * hs;
      const baseR = (THREE.MathUtils.lerp(t.r0, t.r1, tr) + Math.sin(tr * Math.PI) * 0.08) * hs;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const a = u * TAU;
        const wobble = 1 + 0.055 * Math.sin(a * 3 + tIdx * 1.9 + hx) + 0.035 * Math.cos(a * 5 - tIdx);
        const drop = row === 0 ? (hash(i, tIdx * 13) - 0.5) * 0.06 * hs : 0;
        pos.push(Math.cos(a) * baseR * wobble, y + drop, Math.sin(a) * baseR * wobble);
        uvs.push(u * 3.0, tr * 0.9);
      }
    }
    const cols = segs + 1;
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < segs; i++) {
        const a = row * cols + i, b = a + 1, c = a + cols, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    mesh(grp, g, t.mat);
  });

  // 垛顶防雨束草小帽
  const cap = mesh(grp, new THREE.ConeGeometry(0.46 * hs, 0.52 * hs, 10), mats.thatch, [0.04 * hs, 2.34 * hs, -0.02 * hs]);
  cap.rotation.z = -0.06;
  return grp;
}

// The builder appends houses as plots are accepted. Index the original
// centre exclusion discs once, instead of scanning the map for each post.
const plotIndexes = new WeakMap();
function existingPlots(buildings) {
  let index = plotIndexes.get(buildings);
  if (!index || index.count > buildings.length || (index.count && index.last !== buildings[index.count-1])) {
    index = { count:0, cells:new Map() };
    plotIndexes.set(buildings, index);
  }
  const r = Math.sqrt(10.5);
  while (index.count < buildings.length) {
    const b = index.last = buildings[index.count++];
    const p = b?.group?.position;
    if (!p) continue;
    for (let i=Math.floor((p.x-r)/12);i<=Math.floor((p.x+r)/12);i++) {
      for (let j=Math.floor((p.z-r)/12);j<=Math.floor((p.z+r)/12);j++) {
        const key = i*65536+j;
        if (!index.cells.has(key)) index.cells.set(key, []);
        index.cells.get(key).push(p);
      }
    }
  }
  return index.cells;
}
function nearExistingHouse(cells, x, z) {
  const entries = cells?.get(Math.floor(x/12)*65536+Math.floor(z/12));
  if (!entries) return false;
  for (const p of entries) if ((p.x-x)**2+(p.z-z)**2 < 10.5) return true;
  return false;
}

export function planCourtyard({
  x,z,size,angle,baseY,variant,isThatchHouse,groundAt,options = {},
}) {
  const userScale = options.courtyardScale ?? 1.0;
  const design = options.design;
  const checkYard = design || options.checkYard;
  const threshold = design ? design.approach + .29 * design.steps : 1.85;
  const shoulder = design ? design.half + .14 : 2.26;
  const gateHalf = design ? 1.148 : .92;
  const seed = hash(Math.round(x * 3.7), Math.round(z * 5.3));

  // 选择院墙材质类型：彻底改变过去满眼死板白盒子的局面！
  // 乡野场景 88% 采用「树枝柴篱、青竹编篱、斑驳黄泥巴墙、山石矮垣」，仅城镇或极少数士绅宅院用折角青砖粉墙！
  let wallStyle = options.courtyardStyle ?? null;
  if (!wallStyle) {
    if (isThatchHouse) {
      wallStyle = seed < 0.42 ? 'branch' : seed < 0.78 ? 'bamboo' : 'mud';
    } else if (variant === 4 && seed > 0.55) {
      wallStyle = 'white';
    } else {
      // 普通瓦房在乡村同样大量配建黄泥巴大院、青竹大院、乱石院或树枝院，自然古朴！
      wallStyle = seed < 0.34 ? 'mud' : seed < 0.58 ? 'bamboo' : seed < 0.76 ? 'stone' : seed < 0.88 ? 'branch' : 'white';
    }
  } else if (wallStyle === 'urban') {
    wallStyle = (variant === 0 || variant === 4 || variant === 9) && seed > 0.35 ? 'white' : 'mud';
  }
  if (isThatchHouse && (wallStyle === 'white' || wallStyle === 'stone')) {
    wallStyle = seed < 0.5 ? 'branch' : 'bamboo';
  }

  // Leave room for the central approach. Near a road try a broad shallow
  // court, near a neighbour try a narrower deep court before reducing both.
  const yard = design?.yardSize;
  const candidateTiers = design ? [
    [1.12*yard,1.14*yard], [.78*yard,1.08*yard], [1.08*yard,.84*yard],
    [.58*yard,.96*yard], [1.01*yard,.65*yard], [.65*yard,.72*yard],
    [.93*yard,.49*yard], [.46*yard,.62*yard], [.48*yard,.42*yard],
    [.76*yard,.34*yard], [.32*yard,.40*yard], [.48*yard,.28*yard],
  ] : (userScale >= .9 ? [userScale, .72*userScale, .5] : [userScale, .5]).map(k=>[k,k]);

  const centers = groundAt.buildingsRef && existingPlots(groundAt.buildingsRef);
  const existingRoads = groundAt.roadsRef ?? [];
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  const toWorld = (u, v) => [
    x + (u * cosA + v * sinA) * size,
    z + (-u * sinA + v * cosA) * size,
  ];

  let chosenPoly = null;
  let chosenSamples = null;
  let chosenScale = 0;

  for (const [breadth, tierS] of candidateTiers) {
    const halfW = design ? Math.min(shoulder + .42 + 2.72*breadth, (options.yardWidth ?? 14.3)*.5) : 2.35 + 2.45*breadth;
    const frontD = design ? Math.max(threshold+1.37, design.front + 1.32 + 6.84*tierS) : 1.85 + 4.55*tierS;
    const sideBackV = design ? (breadth > .78 ? -.32 : design.front - .62) : tierS >= .82 ? -.45 : .95;
    const gateShift = (seed - 0.5) * 1.15 * tierS; // 院门自然偏心歪斜，极具乡野真趣

    const jitter = (idx, amp) => (hash(x * 0.13 + idx * 7.1, z * 0.17 + idx * 3.3) - 0.5) * amp * tierS;

    // 从屋左侧墙腰出发 -> 左前折角 -> 左前弧折 -> 院门左柱 -> [门阙] -> 院门右柱 -> 右前弧折 -> 右前折角 -> 屋右侧墙腰
    const leftPts = [
      [-shoulder, sideBackV],
      [-(halfW * 0.94) + jitter(1, 0.45), sideBackV + (frontD - sideBackV) * 0.34 + jitter(2, 0.35)],
      [-halfW + jitter(3, 0.52), sideBackV + (frontD - sideBackV) * 0.74 + jitter(4, 0.38)],
      [-(halfW * 0.56) + gateShift * 0.5 + jitter(5, 0.35), frontD + jitter(6, 0.36)],
      [gateShift - gateHalf, frontD + 0.16 * tierS + jitter(7, 0.22)],
    ];
    const rightPts = [
      [gateShift + gateHalf, frontD + 0.12 * tierS + jitter(8, 0.22)],
      [(halfW * 0.56) + gateShift * 0.5 + jitter(9, 0.35), frontD - 0.08 * tierS + jitter(10, 0.36)],
      [halfW + jitter(11, 0.52), sideBackV + (frontD - sideBackV) * 0.70 + jitter(12, 0.38)],
      [(halfW * 0.94) + jitter(13, 0.45), sideBackV + (frontD - sideBackV) * 0.32 + jitter(14, 0.35)],
      [shoulder, sideBackV],
    ];

    const allVerts = [...leftPts, ...rightPts];
    const samples = [];
    let blocked = false;
    // An arrival should be able to stand outside the wicket and turn.
    if (design) {
      const [mx,mz]=toWorld(gateShift,frontD+.64);
      if (groundAt.collisionGuard?.obbOverlapsObstacle(mx,mz,.84,.89,angle,.22,'all'))continue;
      if (groundAt(mx,mz)<.68 || groundAt.isInPaddy?.(mx,mz,.5)) continue;
    }
    const guard = groundAt.collisionGuard ?? null;
    const polyClosed = [...allVerts];
    for (let vi = 0; vi < polyClosed.length && !blocked; vi++) {
      const [u, v] = polyClosed[vi];
      const [wx, wz] = toWorld(u, v);
      const wg = groundAt(wx, wz);
      if (wg < 0.65 || groundAt.isNearWaterfall?.(wx, wz, 8.5) || (!options.allowPaddyOverlap && groundAt.isInPaddy?.(wx, wz, 1.25))) {
        blocked = true;
        break;
      }
      samples.push(wg);

      if (guard) {
        if (guard.pointNearRoad(wx, wz, 0.85)) { blocked = true; break; }
        if (checkYard && guard.pointInObstacle(wx,wz,.21,'all')) { blocked = true; break; }
      } else {
        for (let ri = 0; ri < existingRoads.length; ri++) {
          const r = existingRoads[ri];
          const rPad = Math.max(2.1, (r.width ?? 2.2) * 0.5 + 0.95);
          const rPadSq = rPad * rPad;
          for (let si = 0; si < r.samples.length; si++) {
            const sp = r.samples[si];
            if ((sp[0] - wx) * (sp[0] - wx) + (sp[2] - wz) * (sp[2] - wz) < rPadSq) { blocked = true; break; }
          }
          if (blocked) break;
        }
        if (blocked) break;
      }

      if (nearExistingHouse(centers, wx, wz)) { blocked = true; break; }

      // 同时检测相邻折点连线中点，杜绝院墙跨过道路或切入近邻稻田而两端折点恰好落在外侧
      if (vi > 0 && vi !== leftPts.length) {
        const [pu, pv] = polyClosed[vi - 1];
        const [mx, mz] = toWorld((u + pu) * 0.5, (v + pv) * 0.5);
        if ((checkYard && guard?.segmentHitsObstacle(wx,wz,...toWorld(pu,pv),.15,'all')) ||
            (guard ? guard.pointNearRoad(mx, mz, 0.75) : false) || (!options.allowPaddyOverlap && groundAt.isInPaddy?.(mx, mz, 1.0))) {
          blocked = true;
          break;
        }
      }
    }
    if (blocked) continue;

    for (let r = 0; r <= 3 && !blocked; r++) {
      for (let c = 0; c <= 3; c++) {
        const u = (c / 3 - 0.5) * halfW * 1.85;
        const behind = design?.front ?? 1.65;
        const v = behind + (r / 3) * (frontD - behind);
        const [wx, wz] = toWorld(u, v);
        const wg = groundAt(wx, wz);
        if (wg < 0.65 || groundAt.isNearWaterfall?.(wx, wz, 8.5)) { blocked = true; break; }
        if (guard && guard.pointNearRoad(wx, wz, 0.65)) { blocked = true; break; }
        if (checkYard && (guard?.pointInObstacle(wx,wz,.21,'all') || groundAt.isInPaddy?.(wx,wz,.66))) { blocked=true; break; }
        samples.push(wg);
      }
    }
    if (blocked) continue;

    const minG = Math.min(...samples);
    const maxG = Math.max(...samples);
    if (baseY - minG <= 1.05 && maxG - minG <= 0.92) {
      chosenPoly = { leftPts, rightPts, allVerts, halfW, frontD, sideBackV, gateShift };
      chosenSamples = samples;
      chosenScale = design ? Math.min(1.15,.32+.32*breadth+.46*tierS) : tierS;
      break;
    }
  }

  if (!chosenPoly) return null;

  return { wallStyle, chosenPoly, chosenScale, chosenSamples, toWorld, seed, threshold, gateHalf };
}

export function buildSpaciousIrregularCourtyard(params) {
  const {group, size, angle, baseY, isThatchHouse, mats, groundAt,
    options={}, helpers:{mesh,box,beam,roof}} = params;
  const {design} = options;
  const survey = params.survey ?? planCourtyard(params);
  if (!survey) return null;
  const {wallStyle, chosenPoly, chosenScale, chosenSamples, toWorld, seed, threshold, gateHalf} = survey;
  const { leftPts, rightPts, allVerts, halfW, frontD, gateShift } = chosenPoly;
  group.userData.courtyardStyle = wallStyle;
  const courtyardFootprint = allVerts.map(([u, v]) => toWorld(u, v));
  groundAt.collisionGuard?.registerPolygonObstacle(courtyardFootprint, {
    kind: 'courtyard',
    ref:{outline:courtyardFootprint,style:wallStyle,scale:size},
    yaw: angle,
  });
  const minYardG = Math.min(...chosenSamples);
  const avgYardG = chosenSamples.reduce((a, b) => a + b, 0) / chosenSamples.length;
  const yardFloorY = (avgYardG - baseY) / size + 0.02;
  const localGroundY = (u, v) => {
    const [wx, wz] = toWorld(u, v);
    return (groundAt(wx, wz) - baseY) / size;
  };

  const timberMat = mats.timber ?? mats.wood;
  const mudMat = mats.mudWall ?? mats.sand;
  const bambooMat = mats.reed ?? timberMat;

  if (design) {
    design.gate = {x:gateShift, z:frontD, width:gateHalf*2, halfW, threshold};
    hingeGate(design.gate,leftPts.at(-1),rightPts[0],localGroundY,wallStyle,seed);
    layFlagstones(design,localGroundY,0,threshold,gateShift,frontD-.08,seed);
  } else {
    const stepCount = Math.max(3, Math.round((frontD - threshold + .15) / 0.82));
    for (let s = 0; s < stepCount; s++) {
      const t = (s + 0.5) / stepCount;
      const sv = THREE.MathUtils.lerp(threshold, frontD - 0.15, t);
      const su = gateShift * Math.pow(t, 1.25) + Math.sin(t * Math.PI) * (seed - 0.5) * 0.42;
      const gy = localGroundY(su, sv);
      const stone = box(
        group,
        [0.68 + (s % 2) * 0.16, 0.07, 0.44 + ((s + 1) % 2) * 0.08],
        [su, gy + 0.035, sv],
        s % 3 === 0 ? mats.slate : mats.rock,
      );
      stone.rotation.y = (hash(s, 7) - 0.5) * 0.35;
    }
  }
  if (!design && chosenScale >= 0.68) {
    const padU = gateShift > 0 ? -halfW * 0.44 : halfW * 0.44;
    const padV = threshold + .1 + (frontD - threshold - .1) * 0.48;
    const padG = localGroundY(padU, padV);
    mesh(group, SHARED_DISC_11, mudMat, [padU, padG + 0.02, padV], [1.38 * chosenScale * 1.18, 0.08, 1.38 * chosenScale * 0.92]);
  }

  // 2. 沿左右两条不规则多边折线绘制真实材质围墙/藩篱！
  const drawWallChain = (pts, chainSeed) => {
    for (let i = 1; i < pts.length; i++) {
      const [u0, v0] = pts[i - 1];
      const [u1, v1] = pts[i];
      const segLen = Math.hypot(u1 - u0, v1 - v0);
      if (segLen < 0.25) continue;
      const yaw = Math.atan2(-(v1 - v0), u1 - u0);
      const g0 = localGroundY(u0, v0), g1 = localGroundY(u1, v1);
      const midU = (u0 + u1) * 0.5, midV = (v0 + v1) * 0.5;
      const minSegG = Math.min(g0, g1) - 0.16;
      const avgSegG = (g0 + g1) * 0.5;

      if (wallStyle === 'branch') {
        // 【树枝荆笆柴篱】：粗细高低不一、歪斜交错的原木枯树枝立桩 + 交叉绑扎横斜树枝条！
        const stakeCount = Math.max(3, Math.round(segLen / 0.46));
        for (let k = 0; k <= stakeCount; k++) {
          const kt = k / stakeCount;
          const su = THREE.MathUtils.lerp(u0, u1, kt);
          const sv = THREE.MathUtils.lerp(v0, v1, kt);
          const sg = THREE.MathUtils.lerp(g0, g1, kt);
          const hStake = 0.88 + hash(chainSeed + i * 13, k) * 0.52;
          const leanU = (hash(k * 7, chainSeed + i) - 0.5) * 0.26;
          const leanV = (hash(k * 11, chainSeed + i * 3) - 0.5) * 0.26;
          const rad = 0.026 + hash(k, i * 19) * 0.022;
          const branchMat = k % 3 === 0 ? mats.darkWood : k % 2 === 0 ? timberMat : mats.wood;
          beam(group, [su, sg - 0.14, sv], [su + leanU, sg + hStake, sv + leanV], rad, branchMat, 5);
          // 树枝天然分叉桠杈！
          if (k % 2 === 0) {
            beam(
              group,
              [su + leanU * 0.65, sg + hStake * 0.68, sv + leanV * 0.65],
              [su + leanU + (k % 4 === 0 ? 0.22 : -0.20), sg + hStake + 0.18, sv + leanV + 0.14],
              rad * 0.62,
              branchMat,
              4,
            );
          }
        }
        // 三道高低不平、自然斜穿交织的横绑树枝与斜撑荆条
        for (const [rh0, rh1] of [[0.28, 0.36], [0.58, 0.50], [0.86, 0.94]]) {
          beam(group, [u0, g0 + rh0, v0], [u1, g1 + rh1, v1], 0.024, timberMat, 5);
        }
        beam(group, [u0, g0 + 0.20, v0], [u1, g1 + 0.88, v1], 0.019, mats.wood, 4);
      } else if (wallStyle === 'bamboo') {
        // 【青竹斜编篱落】：青黄交错高低竹竿立柱 + 疏密有致的菱格交叉竹篾片！
        const postSteps = Math.max(2, Math.round(segLen / 0.85));
        for (let k = 0; k <= postSteps; k++) {
          const kt = k / postSteps;
          const bu = THREE.MathUtils.lerp(u0, u1, kt);
          const bv = THREE.MathUtils.lerp(v0, v1, kt);
          const bg = THREE.MathUtils.lerp(g0, g1, kt);
          // A corner belongs to one rail only. Gate ends share the thicker upright.
          if(design && (i>1 && k===0 || chainSeed===11 && i===pts.length-1 && k===postSteps || chainSeed===29 && i===1 && k===0))continue;
          const bh = 1.022 + hash(chainSeed + k, i * 17) * .34;
          if(design) (design.canes??=[]).push([bu,bg,bv,yaw,bh]);
          beam(group, [bu, bg - .14, bv], [bu, bg + bh, bv], design?.033:.036, k % 3 === 0 ? mats.woodLight : bambooMat, 5);
        }
        for (const railH of [0.26, 0.62, 0.98]) {
          beam(group, [u0, g0 + railH, v0], [u1, g1 + railH, v1], 0.024, bambooMat, 5);
        }
        // 菱格斜编青竹篾条
        const weaveCnt = Math.max(2, Math.round(segLen / 0.58));
        for (let w = 0; w < weaveCnt; w++) {
          const wt0 = w / weaveCnt, wt1 = (w + 1) / weaveCnt;
          const wu0 = THREE.MathUtils.lerp(u0, u1, wt0), wv0 = THREE.MathUtils.lerp(v0, v1, wt0), wg0 = THREE.MathUtils.lerp(g0, g1, wt0);
          const wu1 = THREE.MathUtils.lerp(u0, u1, wt1), wv1 = THREE.MathUtils.lerp(v0, v1, wt1), wg1 = THREE.MathUtils.lerp(g0, g1, wt1);
          beam(group, [wu0, wg0 + 0.18, wv0], [wu1, wg1 + 1.02, wv1], 0.016, mats.woodLight, 4);
          beam(group, [wu0, wg0 + 1.02, wv0], [wu1, wg1 + 0.18, wv1], 0.016, bambooMat, 4);
        }
      } else if (wallStyle === 'mud') {
        // 【斑驳夯土泥巴矮墙】：下筑夯土防潮勒脚 + 上筑高低微伏的收分黄泥巴土墙 + 墙头披盖散茅草防雨檐！
        const wallH = 1.02 + (hash(chainSeed, i * 9) - 0.5) * 0.22;
        const topY = avgSegG + wallH;
        const totalH = topY - minSegG;
        const footing = box(group, [segLen + 0.18, Math.max(0.32, avgSegG + 0.26 - minSegG), 0.34], [midU, (minSegG + avgSegG + 0.26) * 0.5, midV], isThatchHouse ? (mats.wattleWall ?? mudMat) : mats.rock);
        footing.rotation.y = yaw;
        // 黄泥巴主墙（两阶收分：下厚上薄，质感浑厚，绝不死板）
        const lowerMud = box(group, [segLen + 0.12, totalH * 0.62, 0.28], [midU, minSegG + totalH * 0.31, midV], mudMat);
        lowerMud.rotation.y = yaw;
        const upperMud = box(group, [segLen + 0.10, totalH * 0.46, 0.22], [midU, topY - totalH * 0.23, midV], i % 2 === 0 ? mudMat : (mats.wattleWall ?? mudMat));
        upperMud.rotation.y = yaw;
        // 泥墙顶斜披防雨黄茅草盖头（宋代与江南乡土夯土墙标志细节！）
        const thatchCap = box(group, [segLen + 0.26, 0.13, 0.44], [midU, topY + 0.05, midV], mats.thatchDark ?? mats.thatch);
        thatchCap.rotation.y = yaw;
        thatchCap.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.04;
      } else if (wallStyle === 'stone') {
        const wallH = .84 + (hash(chainSeed, i*5) - .5)*.16;
        layFieldstone(group,[u0,g0,v0],[u1,g1,v1],wallH,chainSeed*19+i);
      } else {
        // 【折角青砖漏窗粉墙院】（仅限城镇或大户瓦宅）：青石须弥座 + 粉墙 + 什锦空透漏窗 + 黛瓦压脊
        const wallH = 1.24;
        const topY = avgSegG + wallH;
        const base = box(group, [segLen + 0.14, Math.max(0.34, avgSegG + 0.28 - minSegG), 0.26], [midU, (minSegG + avgSegG + 0.28) * 0.5, midV], mats.rock);
        base.rotation.y = yaw;
        if (segLen > 1.8 && i === 2) {
          // 中嵌宋式透空花格漏窗
          const sideL = (segLen - 0.92) * 0.5;
          for (const sgn of [-1, 1]) {
            const off = sgn * (0.46 + sideL * 0.5);
            const pu = midU + Math.cos(yaw) * off, pv = midV - Math.sin(yaw) * off;
            const pane = box(group, [sideL, wallH - 0.24, 0.18], [pu, avgSegG + 0.26 + (wallH - 0.24) * 0.5, pv], mats.wall);
            pane.rotation.y = yaw;
          }
          const sill = box(group, [0.96, 0.28, 0.18], [midU, avgSegG + 0.40, midV], mats.wall);
          sill.rotation.y = yaw;
          const lintel = box(group, [0.96, 0.24, 0.18], [midU, topY - 0.12, midV], mats.wall);
          lintel.rotation.y = yaw;
          const grille = box(group, [0.88, 0.48, 0.08], [midU, avgSegG + 0.78, midV], mats.slate);
          grille.rotation.y = yaw;
        } else {
          const wBody = box(group, [segLen + 0.10, wallH - 0.24, 0.18], [midU, avgSegG + 0.26 + (wallH - 0.24) * 0.5, midV], mats.wall);
          wBody.rotation.y = yaw;
        }
        const cap = box(group, [segLen + 0.20, 0.10, 0.30], [midU, topY + 0.04, midV], mats.roof);
        cap.rotation.y = yaw;
      }
    }
  };

  drawWallChain(leftPts, 11);
  drawWallChain(rightPts, 29);

  // 3. 院门门楼/柴扉构造（依院墙材质自然匹配：歪斜树枝柴门 / 青竹瓜棚拱门 / 黄泥茅草门洞 / 粉墙黛瓦门楼）
  const [glU, glV] = leftPts.at(-1);
  const [grU, grV] = rightPts[0];
  const gMidU = (glU + grU) * 0.5, gMidV = (glV + grV) * 0.5;
  const gGateY = localGroundY(gMidU, gMidV);
  const gateYaw = Math.atan2(-(grV - glV), grU - glU);

  const headroom = design ? .437 : 0;
  if (wallStyle === 'branch' || wallStyle === 'stone') {
    // 粗犷原木立桩 + 半敞开的树枝编织歪柴扉
    beam(group, [glU, gGateY - 0.15, glV], [glU - 0.05, gGateY + 1.38, glV], 0.058, timberMat, 6);
    beam(group, [grU, gGateY - 0.15, grV], [grU + 0.06, gGateY + 1.34, grV], 0.058, timberMat, 6);
    if (!design) {
      const wicket = new THREE.Group();
      wicket.position.set(glU + 0.08, gGateY, glV);
      wicket.rotation.y = gateYaw + .58; // 半敞迎客
      group.add(wicket);
      for (let s = 0; s < 5; s++) {
        beam(wicket, [0.16 + s * 0.18, 0.10, 0], [0.18 + s * 0.18, 0.98 + (s % 2) * 0.08, 0], 0.022, timberMat, 4);
      }
      beam(wicket, [0.05, 0.28, 0], [0.96, 0.32, 0], 0.022, mats.wood, 4);
      beam(wicket, [0.05, 0.78, 0], [0.96, 0.74, 0], 0.022, mats.wood, 4);
    }
  } else if (wallStyle === 'bamboo') {
    // 青竹双柱瓜藤花拱门 + 竹编柴扉
    beam(group, [glU, gGateY - 0.15, glV], [glU, gGateY + headroom + 2.08, glV], 0.052, bambooMat, 6);
    beam(group, [grU, gGateY - 0.15, grV], [grU, gGateY + headroom + 2.08, grV], 0.052, bambooMat, 6);
    beam(group, [glU - 0.15, gGateY + headroom + 2.02, glV], [grU + 0.15, gGateY + headroom + 2.02, grV], 0.044, bambooMat, 6);
    beam(group, [glU - 0.10, gGateY + headroom + 1.82, glV], [grU + 0.10, gGateY + headroom + 1.82, grV], 0.032, mats.woodLight, 5);
    // 门顶攀爬翠绿丝瓜/扁豆藤叶
    if (design) design.gate.vine = [gMidU,gGateY+headroom+2.08,gMidV,gateYaw,Math.hypot(grU-glU,grV-glV)/2.296];
    else {
      mesh(group, SHARED_DODECA, mats.foliage, [gMidU - 0.32, gGateY + headroom + 2.08, gMidV], [0.34 * 1.35, 0.34 * 0.58, 0.34 * 0.95]);
      mesh(group, SHARED_DODECA, mats.foliage, [gMidU + 0.38, gGateY + headroom + 2.02, gMidV], [0.28 * 1.15, 0.28 * 0.52, 0.28 * 0.88]);
      const leafGate = box(group, [0.82, 0.96, 0.04], [glU + 0.36, gGateY + 0.52, glV + 0.28], mats.woodLight);
      leafGate.rotation.y = gateYaw + .52;
    }
  } else if (wallStyle === 'mud') {
    // 原木门框 + 披茅草农家小门楼 + 半掩木板门
    beam(group, [glU, gGateY - 0.16, glV], [glU, gGateY + headroom + 1.92, glV], 0.068, timberMat, 6);
    beam(group, [grU, gGateY - 0.16, grV], [grU, gGateY + headroom + 1.92, grV], 0.068, timberMat, 6);
    beam(group, [glU - 0.18, gGateY + headroom + 1.88, glV], [grU + 0.18, gGateY + headroom + 1.88, grV], 0.062, timberMat, 6);
    const mudHood = buildAuthenticThatchRoof(group, design?2.96:2.25, 1.05, 0.46, [gMidU, gGateY + headroom + 1.92, gMidV], mats, mats.thatchDark ?? mats.thatch, { mesh, beam, box }, mudMat, { style: 'gable' });
    mudHood.rotation.y = gateYaw;
    if (!design) {
      const plankLeaf = box(group, [0.78, 1.42, 0.05], [glU + 0.38, gGateY + 0.74, glV + 0.25], timberMat);
      plankLeaf.rotation.y = gateYaw + .48;
    }
  } else {
    // 粉墙黛瓦独立门楼
    beam(group, [glU, gGateY - 0.16, glV], [glU, gGateY + headroom + 2.05, glV], 0.068, mats.darkWood, 6);
    beam(group, [grU, gGateY - 0.16, grV], [grU, gGateY + headroom + 2.05, grV], 0.068, mats.darkWood, 6);
    beam(group, [glU - 0.12, gGateY + headroom + 1.98, glV], [grU + 0.12, gGateY + headroom + 1.98, grV], 0.065, mats.darkWood, 6);
    roof(group, design?3.04:2.38, 1.12, 0.48, [gMidU, gGateY + headroom + 2.02, gMidV], mats);
    if (!design) {
      const leftLeaf = box(group, [0.74, 1.52, 0.05], [glU + 0.36, gGateY + 0.80, glV + 0.22], mats.darkWood);
      leftLeaf.rotation.y = gateYaw + .44;
    }
  }

  // 4. 充实丰盛的大院田园生活陈设（依院落面积错落布置在房屋左右耳院与前庭，彻底填满空旷感！）
  if (chosenScale >= 0.65) {
    const leftU = -halfW * 0.56, rightU = halfW * 0.56;
    const midV = threshold + .35 + (frontD - threshold - .35) * 0.46;
    const gLeft = localGroundY(leftU, midV);
    const gRight = localGroundY(rightU, midV);

    if (wallStyle === 'white') {
      // 士绅雅院：青石圆案石鼓凳 + 湖石修竹盆景 + 太平大水缸
      mesh(group, SHARED_MILL_10, mats.rock, [leftU, gLeft + 0.24, midV], [0.22, 0.48, 0.22]);
      mesh(group, SHARED_MILL_10, mats.slate, [leftU, gLeft + 0.50, midV], [0.54, 0.08, 0.54]);
      for (const du of [-0.58, 0.58]) {
        mesh(group, SHARED_MILL_10, mats.rock, [leftU + du, gLeft + 0.16, midV], [0.16, 0.32, 0.16]);
      }
      const taihu = mesh(group, SHARED_DODECA, mats.jadeRock, [rightU + 0.2, gRight + 0.48, midV - 0.2], [0.42 * 0.85, 0.42 * 1.42, 0.42 * 0.76]);
      taihu.rotation.set(0.18, 0.52, -0.14);
      mesh(group, SHARED_DODECA, mats.foliage, [rightU - 0.25, gRight + 0.44, midV + 0.2], [0.36 * 1.2, 0.36 * 0.9, 0.36 * 1.1]);
    } else {
      // 乡野大院左侧：成片青翠菜畦垄 + 竹搭瓜豆棚架 + 院角小草垛/柴薪棚
      for (let row = 0; row < (chosenScale >= 0.9 ? 3 : 2); row++) {
        const rv = midV - 0.65 + row * 0.72;
        const rg = localGroundY(leftU, rv);
        if (design) {
          design.rows ??= [];
          design.rows.push([leftU,rg+.027,rv,.034*Math.sin(seed*7+row),chosenScale]);
          continue;
        }
        box(group, [1.58 * chosenScale, 0.13, 0.48], [leftU, rg + 0.06, rv], mudMat);
        for (const vu of [-0.52, 0, 0.52]) {
          mesh(group, SHARED_DODECA, mats.foliage, [leftU + vu * chosenScale, rg + 0.20, rv], [0.17 * 1.18, 0.17 * 0.68, 0.17 * 1.05]);
        }
      }
      // 院角袖珍束腰草垛（大院专属农家烟火味！）
      if (chosenScale >= .85 && design)storeRice(design,allVerts,localGroundY,seed);
      else if (chosenScale >= .85) {
        const rickU = -halfW * .71, rickV = 1.25;
        buildAuthenticHaystack(group, rickU, localGroundY(rickU, rickV), rickV, 0.56, mats, { mesh, beam });
      }

      if(design){
        layWorkCourt(design,allVerts,seed,chosenScale,localGroundY);
      }else{
        // 乡野大院右侧：大圆苇席晒谷场 + 青石手推小磨 / 竹竿晾晒架 + 大小酱菜陶瓮群
        mesh(group, SHARED_DISC_11, mats.thatch, [rightU, gRight + 0.03, midV], [0.95 * chosenScale, 0.05, 0.95 * chosenScale]);
        if (seed > 0.45) {
          // 青石手推小石磨
          const mu = rightU - 0.35, mv = midV + 1.05, mg = localGroundY(mu, mv);
          mesh(group, SHARED_MILL_10, mats.rock, [mu, mg + 0.21, mv], [0.35, 0.42, 0.35]);
          mesh(group, SHARED_MILL_10, mats.slate, [mu, mg + 0.46, mv], [0.46, 0.10, 0.46]);
          mesh(group, SHARED_MILL_10, mats.rock, [mu, mg + 0.59, mv], [0.34, 0.18, 0.34]);
          beam(group, [mu + 0.18, mg + 0.62, mv], [mu + 0.58, mg + 0.72, mv + 0.25], 0.026, timberMat, 5);
        } else {
          // 双竹叉晾晒衣布横竿
          const lu0 = rightU - 0.75, lu1 = rightU + 0.75, lv = midV + 1.05;
          const lg = localGroundY(rightU, lv);
          beam(group, [lu0, lg, lv], [lu0, lg + 1.78, lv], 0.032, bambooMat, 5);
          beam(group, [lu1, lg, lv], [lu1, lg + 1.78, lv], 0.032, bambooMat, 5);
          beam(group, [lu0 - 0.15, lg + 1.72, lv], [lu1 + 0.15, lg + 1.72, lv], 0.026, bambooMat, 5);
          box(group, [0.76, 0.92, 0.03], [rightU, lg + 1.22, lv], mats.wall);
        }
      }
      // 檐角错落陶水缸与酱坛
      const jarU = design ? design.half-.79 : 2.55, jarV = design ? threshold+.05 : 1.65, jg = localGroundY(jarU, jarV);
      if (design) design.jars = [jarU,jg,jarV,.12];
      else {
        mesh(group, SHARED_JAR_8, timberMat, [jarU, jg + 0.26, jarV], [0.24, 0.52, 0.24]);
        mesh(group, SHARED_JAR_8, mats.darkWood, [jarU + 0.42, jg + 0.19, jarV + 0.22], [0.18, 0.38, 0.18]);
      }
    }
  }

  return courtyardFootprint;
}

