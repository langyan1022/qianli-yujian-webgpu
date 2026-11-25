import * as THREE from 'three/webgpu';
import {
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addDougongBracketRow,
  addMullionedWindowOrDoor,
} from './song-architecture-kit.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash2 = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
};

let cachedWallMaterials = null;

/**
 * 程序化生成宋式顺丁错缝青砖 / 北境条石城砖 DataTexture（纯内存像素，浏览器 WebGL 与 Node 测试双端通用）
 */
function createCoursedBrickDataTextures({
  size = 512,
  courses = 16,
  colsPerCourse = 5,
  baseRGB = [96, 108, 112],
  mortarRGB = [184, 182, 173],
  jointPx = 2.4,
  kilnVar = 18,
  grainVar = 9,
} = {}) {
  const data = new Uint8Array(size * size * 4);
  const bump = new Uint8Array(size * size * 4);
  const courseH = size / courses;
  const brickW = size / colsPerCourse;

  for (let py = 0; py < size; py++) {
    const courseIdx = Math.floor(py / courseH);
    const localY = py - courseIdx * courseH;
    // 一顺一丁（顺砖行与丁砖行交替错缝）
    const isHeaderRow = courseIdx % 2 === 1;
    const effBrickW = isHeaderRow ? brickW * 0.5 : brickW;
    const rowOffset = ((courseIdx * 0.37) % 1) * brickW + (isHeaderRow ? effBrickW * 0.5 : 0);

    // 墙面自然水迹微风化带
    const weatherWave = Math.sin((py / size) * Math.PI * 2.0) * 4.0;

    for (let px = 0; px < size; px++) {
      const shiftedX = (px + rowOffset) % size;
      const brickIdx = Math.floor(shiftedX / effBrickW);
      const localX = shiftedX - brickIdx * effBrickW;

      // 细微手工灰缝扰动，避免机械直线感
      const jitter = (hash2(px * 0.25, py * 0.25) - 0.5) * 0.65;
      const distHJoint = Math.min(localY, courseH - localY) + jitter;
      const distVJoint = Math.min(localX, effBrickW - localX) + jitter;
      const minJointDist = Math.min(distHJoint, distVJoint);

      const idx = (py * size + px) * 4;
      const fineNoise = (hash2(px * 1.7 + courseIdx * 13, py * 1.9 + brickIdx * 7) - 0.5) * 2.0;

      if (minJointDist < jointPx) {
        // 白灰糯米砂浆砖缝（微凹陷于砖面）
        const edgeBlend = clamp(minJointDist / Math.max(0.6, jointPx), 0, 1);
        const mShade = 0.90 + 0.10 * edgeBlend + fineNoise * 0.04;
        data[idx] = clamp(Math.round(mortarRGB[0] * mShade), 0, 255);
        data[idx + 1] = clamp(Math.round(mortarRGB[1] * mShade), 0, 255);
        data[idx + 2] = clamp(Math.round(mortarRGB[2] * mShade), 0, 255);
        data[idx + 3] = 255;

        const bVal = clamp(Math.round(48 + edgeBlend * 72 + fineNoise * 8), 0, 255);
        bump[idx] = bVal;
        bump[idx + 1] = bVal;
        bump[idx + 2] = bVal;
        bump[idx + 3] = 255;
      } else {
        // 单块城砖窑变色差（青黛 / 铁灰 / 暖青微差）+ 砖面手工切磨肌理
        const bSeed1 = hash2(courseIdx * 31 + 7, brickIdx * 17 + 3);
        const bSeed2 = hash2(brickIdx * 23 + 11, courseIdx * 13 + 5);
        const lumShift = (bSeed1 - 0.5) * 2.0 * kilnVar + fineNoise * grainVar + weatherWave;
        const warmShift = (bSeed2 - 0.5) * 8.0;
        // 砖棱微倒角高光与立体凸起
        const chamfer = clamp((minJointDist - jointPx) / 2.6, 0, 1);
        const edgeDarken = (1 - chamfer) * -7.0;

        data[idx] = clamp(Math.round(baseRGB[0] + lumShift + warmShift * 0.7 + edgeDarken), 0, 255);
        data[idx + 1] = clamp(Math.round(baseRGB[1] + lumShift + warmShift * 0.2 + edgeDarken), 0, 255);
        data[idx + 2] = clamp(Math.round(baseRGB[2] + lumShift - warmShift * 0.5 + edgeDarken), 0, 255);
        data[idx + 3] = 255;

        const bVal = clamp(Math.round(168 + chamfer * 56 + (bSeed1 - 0.5) * 18 + fineNoise * 14), 0, 255);
        bump[idx] = bVal;
        bump[idx + 1] = bVal;
        bump[idx + 2] = bVal;
        bump[idx + 3] = 255;
      }
    }
  }

  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.DataTexture(bump, size, size, THREE.RGBAFormat);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.generateMipmaps = true;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * 获取全局共享的宋代城砖材质库（县城青灰包砖、江南州城青黛城砖、北境军州虎皮条石砖）
 */
export function getSongCityWallMaterials() {
  if (cachedWallMaterials) return cachedWallMaterials;

  const countyTex = createCoursedBrickDataTextures({
    size: 512,
    courses: 16,
    colsPerCourse: 5,
    baseRGB: [98, 111, 114],
    mortarRGB: [192, 189, 179],
    jointPx: 2.5,
    kilnVar: 19,
    grainVar: 8,
  });

  const prefectTex = createCoursedBrickDataTextures({
    size: 512,
    courses: 16,
    colsPerCourse: 5,
    baseRGB: [88, 100, 105],
    mortarRGB: [196, 194, 186],
    jointPx: 2.5,
    kilnVar: 17,
    grainVar: 8,
  });

  const northAshlarTex = createCoursedBrickDataTextures({
    size: 512,
    courses: 10,
    colsPerCourse: 3.5,
    baseRGB: [96, 107, 108],
    mortarRGB: [176, 175, 166],
    jointPx: 3.2,
    kilnVar: 22,
    grainVar: 11,
  });

  // 江南州城顺丁青石条板铺地（温润青白条石色差 + 微凹青苔灰缝 + 錾道凹凸肌理）
  const jiangnanPaveTex = createCoursedBrickDataTextures({
    size: 512,
    courses: 12,
    colsPerCourse: 3.5,
    baseRGB: [134, 142, 138],
    mortarRGB: [92, 104, 94],
    jointPx: 2.6,
    kilnVar: 15,
    grainVar: 9,
  });

  // 北境军州与海港大青石方砖铺地（厚重错缝花岗青石板 + 砂灰勾缝肌理）
  const northPaveTex = createCoursedBrickDataTextures({
    size: 512,
    courses: 9,
    colsPerCourse: 4.0,
    baseRGB: [136, 143, 138],
    mortarRGB: [104, 110, 103],
    jointPx: 3.0,
    kilnVar: 17,
    grainVar: 10,
  });

  const jiangnanBluestonePave = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: jiangnanPaveTex.map,
    bumpMap: jiangnanPaveTex.bumpMap,
    bumpScale: 0.055,
    roughness: 0.86,
  });
  jiangnanBluestonePave.userData.isSongRoad = true;

  const northFlagstonePave = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: northPaveTex.map,
    bumpMap: northPaveTex.bumpMap,
    bumpScale: 0.062,
    roughness: 0.87,
  });
  northFlagstonePave.userData.isSongRoad = true;

  cachedWallMaterials = {
    countyBrick: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: countyTex.map,
      bumpMap: countyTex.bumpMap,
      bumpScale: 0.085,
      roughness: 0.86,
    }),
    countyBrickDark: new THREE.MeshStandardMaterial({
      color: 0xd9e0e2,
      map: countyTex.map,
      bumpMap: countyTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.89,
    }),
    prefectBrick: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: prefectTex.map,
      bumpMap: prefectTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.85,
    }),
    prefectBrickDark: new THREE.MeshStandardMaterial({
      color: 0xd6dde0,
      map: prefectTex.map,
      bumpMap: prefectTex.bumpMap,
      bumpScale: 0.095,
      roughness: 0.88,
    }),
    northAshlarBrick: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: northAshlarTex.map,
      bumpMap: northAshlarTex.bumpMap,
      bumpScale: 0.11,
      roughness: 0.87,
    }),
    northAshlarDark: new THREE.MeshStandardMaterial({
      color: 0xd4dbdd,
      map: northAshlarTex.map,
      bumpMap: northAshlarTex.bumpMap,
      bumpScale: 0.115,
      roughness: 0.89,
    }),
    jiangnanBluestonePave,
    northFlagstonePave,
    loopholeRecess: new THREE.MeshStandardMaterial({
      color: 0x1b2124,
      roughness: 0.95,
    }),
    stringcourseStone: new THREE.MeshStandardMaterial({
      color: 0xbec0b6,
      roughness: 0.80,
    }),
  };

  return cachedWallMaterials;
}

/**
 * 依《营造法式·壕寨制度》构造上敛下丰「收分」包砖城墙体或墩台几何，并按世界真实米制写入 UV（任意长短墙段砖块比例恒定不拉伸！）
 * 局部坐标中心为 (0, 0, 0)，X 为墙长方向 [-len/2, len/2]，Y 为高度 [-height/2, height/2]，Z 为厚度方向（底宽 bottomThick，顶宽 topThick）
 */
export function createBatteredWallGeometry(
  len,
  height,
  bottomThick,
  topThick = bottomThick * 0.82,
  uvTileMeters = 1.92,
) {
  const hx = len * 0.5;
  const hy = height * 0.5;
  const hb = bottomThick * 0.5;
  const ht = topThick * 0.5;

  // 8 corners: bottom 4 (-hy), top 4 (+hy)
  const p = {
    b0: [-hx, -hy, hb],
    b1: [hx, -hy, hb],
    b2: [hx, -hy, -hb],
    b3: [-hx, -hy, -hb],
    t0: [-hx, hy, ht],
    t1: [hx, hy, ht],
    t2: [hx, hy, -ht],
    t3: [-hx, hy, -ht],
  };

  const positions = [];
  const uvs = [];
  const indices = [];

  const pushQuad = (a, b, c, d, uFn, vFn) => {
    const base = positions.length / 3;
    for (const pt of [a, b, c, d]) {
      positions.push(pt[0], pt[1], pt[2]);
      uvs.push(uFn(pt), vFn(pt));
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const uX = pt => (pt[0] + hx) / uvTileMeters;
  const uXNeg = pt => (hx - pt[0]) / uvTileMeters;
  const vY = pt => (pt[1] + hy) / uvTileMeters;
  const uZ = pt => (pt[2] + hb) / uvTileMeters;

  // +Z 外/前坡面
  pushQuad(p.b0, p.b1, p.t1, p.t0, uX, vY);
  // -Z 内/后坡面
  pushQuad(p.b2, p.b3, p.t3, p.t2, uXNeg, vY);
  // +X 端面
  pushQuad(p.b1, p.b2, p.t2, p.t1, uZ, vY);
  // -X 端面
  pushQuad(p.b3, p.b0, p.t0, p.t3, uZ, vY);
  // +Y 顶面
  pushQuad(p.t0, p.t1, p.t2, p.t3, uX, uZ);
  // -Y 底面
  pushQuad(p.b3, p.b2, p.b1, p.b0, uX, uZ);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function addBatteredBrickBlock(
  parent,
  [len, height, bottomThick],
  pos,
  mat,
  { batterRatio = 0.84, uvTileMeters = 1.92, rotY = 0 } = {},
) {
  const geom = createBatteredWallGeometry(len, height, bottomThick, bottomThick * batterRatio, uvTileMeters);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rotY) mesh.rotation.y = rotY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * 依山势连续顺坡的收分包砖城墙段（局部 Z 沿墙身 [-len/2, +len/2]，X 为墙厚，Y 为世界标高偏移）：
 * 顶面从 (z=-len/2, yTop0) 严丝合缝斜坡过渡至 (z=+len/2, yTop1)，彻底杜绝平顶方块切穿斜坡马道的锯齿断阶！
 * 砖缝 V 坐标按真实世界水平海拔写入，令斜坡山城墙砖缝始终保持真实砌筑水平行！
 */
export function createSlopedBatteredWallGeometry({
  len,
  yBot0,
  yBot1,
  yTop0,
  yTop1,
  bottomThick = 3.9,
  topThick = 3.3,
  uvTileMeters = 2.08,
  uOffset = 0,
}) {
  const hz = len * 0.5;
  const hb = bottomThick * 0.5;
  const ht = topThick * 0.5;

  // 8 vertices: z = -hz (end 0) and z = +hz (end 1)
  const b0L = [-hb, yBot0, -hz];
  const b0R = [hb, yBot0, -hz];
  const b1L = [-hb, yBot1, hz];
  const b1R = [hb, yBot1, hz];
  const t0L = [-ht, yTop0, -hz];
  const t0R = [ht, yTop0, -hz];
  const t1L = [-ht, yTop1, hz];
  const t1R = [ht, yTop1, hz];

  const positions = [];
  const uvs = [];
  const indices = [];

  const pushQuad = (a, b, c, d, uFn, vFn) => {
    const base = positions.length / 3;
    for (const pt of [a, b, c, d]) {
      positions.push(pt[0], pt[1], pt[2]);
      uvs.push(uFn(pt), vFn(pt));
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  const uZ = pt => (uOffset + pt[2] + hz) / uvTileMeters;
  const uZNeg = pt => (uOffset + hz - pt[2]) / uvTileMeters;
  const vY = pt => pt[1] / uvTileMeters;
  const uX = pt => (pt[0] + hb) / uvTileMeters;

  // +X 坡面
  pushQuad(b1R, b0R, t0R, t1R, uZNeg, vY);
  // -X 坡面
  pushQuad(b0L, b1L, t1L, t0L, uZ, vY);
  // +Z 端面
  pushQuad(b1L, b1R, t1R, t1L, uX, vY);
  // -Z 端面
  pushQuad(b0R, b0L, t0L, t0R, uX, vY);
  // +Y 顺坡顶面
  pushQuad(t0L, t1L, t1R, t0R, uZ, uX);
  // -Y 底面
  pushQuad(b0R, b1R, b1L, b0L, uZ, uX);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * 在城墙顶面精确建造宋制「外侧雉堞垛口（含挑檐腰线、射孔、黛瓦披水顶）+ 内侧低矮女墙宇墙」
 * localOutZ 严格为 +1 或 -1，指向城外护城河/旷野方向！
 */
export function buildSongWallParapets(
  parent,
  {
    len,
    walkTopY,
    topThick,
    localOutZ = 1,
    brickMat,
    darkBrickMat,
    slabMat,
    roofMat,
    box,
    innerGapRange = null,
    outerGapRanges = [],
    skipInnerWall = false,
    endInset = 0,
    endInsetStart = null,
    endInsetEnd = null,
    merlonStep = 2.36,
    merlonPitch = null,
    merlonWidth = 1.44,
    merlonHeight = 0.78,
    baseBreastHeight = 0.42,
    breastHeight = null,
  },
) {
  const kitMats = getSongCityWallMaterials();
  const outSign = localOutZ >= 0 ? 1 : -1;
  const merlonZ = outSign * (topThick * 0.5 - 0.22);
  const innerZ = -outSign * (topThick * 0.5 - 0.18);
  const effStep = merlonPitch ?? merlonStep;
  const effBreastH = breastHeight ?? baseBreastHeight;
  const insetL = endInsetStart ?? endInset;
  const insetR = endInsetEnd ?? endInset;
  const xStart = -len * 0.5 + insetL;
  const xEnd = len * 0.5 - insetR;
  if (xEnd - xStart < 0.65) return;

  // 将 [xStart, xEnd] 按 outerGapRanges（如马面敞口）拆分为连续无遮挡外墙段
  const sortedGaps = (outerGapRanges || [])
    .filter(r => Array.isArray(r) && r.length >= 2 && r[1] > r[0])
    .map(([a, b]) => [Math.max(xStart, a), Math.min(xEnd, b)])
    .filter(([a, b]) => b > a + 0.05)
    .sort((p, q) => p[0] - q[0]);

  const outerSpans = [];
  let cursor = xStart;
  for (const [g0, g1] of sortedGaps) {
    if (g0 > cursor + 0.35) outerSpans.push([cursor, g0]);
    cursor = Math.max(cursor, g1);
  }
  if (xEnd > cursor + 0.35) outerSpans.push([cursor, xEnd]);

  // 1) 外侧挑檐白石压阑腰线与下槛胸墙（严格避开马面敞口与角楼内缩，绝不封堵马面！）
  for (const [s0, s1] of outerSpans) {
    const sLen = s1 - s0;
    const sMid = (s0 + s1) * 0.5;
    box(
      parent,
      [sLen + 0.12, 0.16, 0.42],
      [sMid, walkTopY - 0.14, outSign * (topThick * 0.5 + 0.04)],
      kitMats.stringcourseStone,
    );
    addBatteredBrickBlock(
      parent,
      [sLen, effBreastH, 0.42],
      [sMid, walkTopY + effBreastH * 0.5, merlonZ],
      darkBrickMat ?? brickMat,
      { batterRatio: 0.96, uvTileMeters: 1.92 },
    );
  }

  // 2) 外侧成排雉堞垛口 + 射孔瞭望眼 + 黛瓦披水压顶（自动跳过马面敞口与端头角楼退界！）
  const usableLen = xEnd - xStart;
  const merlonCount = Math.max(1, Math.floor((usableLen - 0.45) / effStep));
  const midX = (xStart + xEnd) * 0.5;
  for (let m = 0; m < merlonCount; m++) {
    const lx = midX - ((merlonCount - 1) * 0.5 - m) * effStep;
    const mHalf = merlonWidth * 0.5 + 0.08;
    if (lx - mHalf < xStart - 0.06 || lx + mHalf > xEnd + 0.06) continue;
    if (sortedGaps.some(([g0, g1]) => lx + mHalf > g0 && lx - mHalf < g1)) continue;

    const mCenterY = walkTopY + effBreastH + merlonHeight * 0.5;
    addBatteredBrickBlock(
      parent,
      [merlonWidth, merlonHeight, 0.40],
      [lx, mCenterY, merlonZ],
      brickMat,
      { batterRatio: 0.94, uvTileMeters: 1.92 },
    );
    if (merlonWidth >= 1.1) {
      box(
        parent,
        [0.16, merlonHeight * 0.48, 0.44],
        [lx, mCenterY - 0.04, merlonZ],
        kitMats.loopholeRecess,
      );
    }
    const capY = walkTopY + effBreastH + merlonHeight;
    box(parent, [merlonWidth + 0.14, 0.11, 0.50], [lx, capY + 0.055, merlonZ], roofMat);
    box(parent, [merlonWidth + 0.06, 0.07, 0.24], [lx, capY + 0.13, merlonZ], slabMat);
  }

  // 3) 内侧低矮连续宇墙/女墙（马面台面可传 skipInnerWall: true 省略内墙，避免城道正中竖起孤墙！）
  if (!skipInnerWall) {
    const addInnerSpan = (x0, x1) => {
      const spanLen = x1 - x0;
      if (spanLen < 0.45) return;
      const cxLocal = (x0 + x1) * 0.5;
      addBatteredBrickBlock(
        parent,
        [spanLen, 0.66, 0.30],
        [cxLocal, walkTopY + 0.33, innerZ],
        darkBrickMat ?? brickMat,
        { batterRatio: 0.96, uvTileMeters: 1.92 },
      );
      box(parent, [spanLen + 0.08, 0.10, 0.38], [cxLocal, walkTopY + 0.71, innerZ], slabMat);
    };

    if (innerGapRange) {
      addInnerSpan(xStart, Math.max(xStart, innerGapRange[0]));
      addInnerSpan(Math.min(xEnd, innerGapRange[1]), xEnd);
    } else {
      addInnerSpan(xStart, xEnd);
    }
  }
}

/**
 * 北宋《营造法式》城垣重檐歇山谯楼 / 城角敌楼通用建造器
 * 彻底根除无门无窗的红白方盒子：配外檐朱漆明柱、阑额普拍枋、斗栱铺作、二层平座勾栏、直棂花窗，
 * 并在所有连接马道城墙的方向（openDirs: ['+x','-x','+z','-z']）洞开真实穿行城门与内掩朱漆双扇门！
 */
export function buildSongRampartTower(
  parent,
  {
    x = 0,
    y = 0,
    yBase = null,
    baseY = null,
    z = 0,
    rotY = 0,
    width = 9.2,
    depth = 9.2,
    stories = 2,
    h1 = 3.65,
    h2 = 2.85,
    openDirs = ['+z', '-z'],
    wallMat = null,
    upperWallMat = null,
    colMat = null,
    trimMat = null,
    roofTileMat = null,
    plinthMat = null,
    plaqueMat = null,
    plaqueDirs = [],
    plaqueOutZ = 0,
  } = {},
) {
  const km = getSongArchKitMaterials();
  const wMat = wallMat ?? km.whitePlaster;
  const uMat = upperWallMat ?? km.vermilion;
  const cMat = colMat ?? km.vermilion;
  const tMat = trimMat ?? km.cypressDark;
  const rMat = roofTileMat ?? km.greyTile;
  const pMat = plinthMat ?? km.ashlarDark;
  const openSet = new Set(openDirs || []);
  const plaqueSet = new Set(plaqueDirs || []);
  if (plaqueOutZ > 0) plaqueSet.add('+z');
  else if (plaqueOutZ < 0) plaqueSet.add('-z');

  const effY = yBase ?? baseY ?? y ?? 0;
  const g = new THREE.Group();
  g.name = 'song-rampart-tower';
  g.position.set(x, effY, z);
  if (rotY) g.rotation.y = rotY;
  parent.add(g);

  const addLocalMesh = (geom, mat, pos, rot = null) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const lBox = (sz, pos, mat, ry = 0) =>
    addLocalMesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat, pos, ry ? [0, ry, 0] : null);

  // 0) 青白条石须弥台基（城道穿门方向留平顺过门石，不设绊脚高槛）
  const plinthH = 0.24;
  lBox([width + 0.56, plinthH, depth + 0.56], [0, plinthH * 0.5, 0], pMat);

  const hw = width * 0.5;
  const hd = depth * 0.5;
  const doorW = Math.min(2.65, Math.min(width, depth) * 0.36);
  const doorH = Math.min(2.68, h1 - 0.72);
  const wallT = 0.30;

  // 1) 首层四面墙体（openDirs 面正中真实掏空 doorW × doorH 穿行券门洞 + 向内半掩朱漆板门；闭口面镶嵌宋式直棂花窗！）
  const buildStory1Face = (alongX, sign, dirTag) => {
    const span = alongX ? width - 0.36 : depth - 0.36;
    const faceOffset = (alongX ? hd : hw) - 0.20;
    const fx = alongX ? 0 : sign * faceOffset;
    const fz = alongX ? sign * faceOffset : 0;
    const faceYaw = alongX ? (sign > 0 ? 0 : Math.PI) : (sign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    const isOpen = openSet.has(dirTag);

    const fg = new THREE.Group();
    fg.position.set(fx, plinthH, fz);
    fg.rotation.y = faceYaw;
    g.add(fg);

    const fBox = (sz, pos, mat, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (ry) m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      fg.add(m);
      return m;
    };

    if (isOpen) {
      const sideW = Math.max(0.45, (span - doorW) * 0.5);
      for (const s of [-1, 1]) {
        fBox([sideW, h1, wallT], [s * (doorW * 0.5 + sideW * 0.5), h1 * 0.5, 0], wMat);
        // 朱漆门框立颊与门簪抱鼓石础
        fBox([0.16, doorH + 0.14, wallT + 0.10], [s * (doorW * 0.5 + 0.06), (doorH + 0.14) * 0.5, 0.02], cMat);
        // 向楼内旋转敞开的朱漆铜钉城楼双扇板门（真实可穿行！）
        const leafW = doorW * 0.46;
        fBox(
          [leafW, doorH - 0.06, 0.08],
          [s * (doorW * 0.5 - 0.16), (doorH - 0.06) * 0.5, -leafW * 0.44],
          cMat,
          s * 1.18,
        );
        if (sideW >= 2.15) {
          addMullionedWindowOrDoor(fg, {
            width: Math.min(1.45, sideW - 0.65),
            height: 1.28,
            pos: [s * (doorW * 0.5 + sideW * 0.5), h1 * 0.54, wallT * 0.5 + 0.02],
            isDoor: false,
            bays: 3,
          });
        }
      }
      const lintelH = h1 - doorH;
      fBox([doorW + 0.24, lintelH, wallT], [0, doorH + lintelH * 0.5, 0], wMat);
      fBox([doorW + 0.36, 0.18, wallT + 0.14], [0, doorH + 0.07, 0.02], cMat);
      for (const zx of [-0.48, 0.48]) {
        fBox([0.14, 0.14, wallT + 0.22], [zx, doorH + 0.07, 0.04], tMat);
      }
      // 门洞内深色通透地面铺石
      fBox([doorW, 0.05, 1.35], [0, 0.025, -0.45], pMat);
    } else {
      fBox([span, h1, wallT], [0, h1 * 0.5, 0], wMat);
      const winCount = span >= 9.6 ? 3 : 2;
      for (let wIdx = 0; wIdx < winCount; wIdx++) {
        const wxOff = (wIdx - (winCount - 1) * 0.5) * (span / (winCount + 0.35));
        addMullionedWindowOrDoor(fg, {
          width: Math.min(1.75, span / (winCount + 0.9)),
          height: 1.42,
          pos: [wxOff, h1 * 0.54, wallT * 0.5 + 0.02],
          isDoor: false,
          bays: 3,
        });
      }
    }
  };

  buildStory1Face(true, 1, '+z');
  buildStory1Face(true, -1, '-z');
  buildStory1Face(false, 1, '+x');
  buildStory1Face(false, -1, '-x');

  // 首层外圈朱漆檐柱、角柱与阑额普拍枋
  const colsX = Math.max(3, Math.round(width / 3.0) + 1);
  const colsZ = Math.max(3, Math.round(depth / 3.0) + 1);
  const colGeo1 = new THREE.CylinderGeometry(0.145, 0.165, h1, 9);
  const baseGeo1 = new THREE.CylinderGeometry(0.22, 0.26, 0.16, 9);
  for (let ix = 0; ix < colsX; ix++) {
    const px = -hw + 0.18 + (ix / (colsX - 1)) * (width - 0.36);
    for (const [pz, tag] of [[-hd + 0.18, '-z'], [hd - 0.18, '+z']]) {
      if (openSet.has(tag) && Math.abs(px) < doorW * 0.5 + 0.18) continue;
      addLocalMesh(baseGeo1, pMat, [px, plinthH + 0.08, pz]);
      addLocalMesh(colGeo1, cMat, [px, plinthH + h1 * 0.5, pz]);
    }
  }
  for (let iz = 1; iz < colsZ - 1; iz++) {
    const pz = -hd + 0.18 + (iz / (colsZ - 1)) * (depth - 0.36);
    for (const [px, tag] of [[-hw + 0.18, '-x'], [hw - 0.18, '+x']]) {
      if (openSet.has(tag) && Math.abs(pz) < doorW * 0.5 + 0.18) continue;
      addLocalMesh(baseGeo1, pMat, [px, plinthH + 0.08, pz]);
      addLocalMesh(colGeo1, cMat, [px, plinthH + h1 * 0.5, pz]);
    }
  }
  lBox([width + 0.08, 0.20, 0.22], [0, plinthH + h1 - 0.14, hd - 0.16], tMat);
  lBox([width + 0.08, 0.20, 0.22], [0, plinthH + h1 - 0.14, -hd + 0.16], tMat);
  lBox([0.22, 0.20, depth + 0.08], [hw - 0.16, plinthH + h1 - 0.14, 0], tMat);
  lBox([0.22, 0.20, depth + 0.08], [-hw + 0.16, plinthH + h1 - 0.14, 0], tMat);

  addDougongBracketRow(g, {
    width: width + 0.16,
    depth: depth + 0.16,
    y: plinthH + h1 + 0.04,
    countX: Math.max(4, colsX + 1),
    countZ: Math.max(4, colsZ + 1),
    scale: 0.90,
  });

  // 首层飞檐歇山腰檐（若为单层敌楼则直接收束为大屋顶）
  const eave1W = width + 3.0;
  const eave1D = depth + 3.0;
  const roof1Rise = stories >= 2 ? 1.38 : 2.05;
  const roof1 = getCurvedXieshanRoofGeometries(eave1W, eave1D, roof1Rise);
  addLocalMesh(roof1.tileGeom, rMat, [0, plinthH + h1 + 0.18, 0]);
  addLocalMesh(roof1.trimGeom, tMat, [0, plinthH + h1 + 0.18, 0]);

  if (stories < 2) {
    if (plaqueMat) {
      for (const dir of plaqueSet) {
        if (dir === '+z' || dir === '-z') {
          lBox([2.35, 0.62, 0.14], [0, plinthH + h1 - 0.30, (dir === '+z' ? 1 : -1) * (hd + 0.06)], plaqueMat, dir === '-z' ? Math.PI : 0);
        } else {
          lBox([2.35, 0.62, 0.14], [(dir === '+x' ? 1 : -1) * (hw + 0.06), plinthH + h1 - 0.30, 0], plaqueMat, dir === '+x' ? Math.PI * 0.5 : -Math.PI * 0.5);
        }
      }
    }
    return g;
  }

  // 2) 二层「平座勾栏」挑廊（四周悬挑寻杖勾栏瞭望回廊）+ 退缩二层敌楼木构格扇身 + 重檐九脊歇山大顶！
  const y2 = plinthH + h1 + 0.86;
  const w2 = Math.max(4.6, width * 0.78);
  const d2 = Math.max(4.6, depth * 0.78);
  const balW = w2 + 1.56;
  const balD = d2 + 1.56;

  // 平座承重木台与四面朱漆寻杖勾栏
  lBox([balW, 0.22, balD], [0, y2, 0], tMat);
  const railH = 0.68;
  for (const sz of [-balD * 0.5 + 0.10, balD * 0.5 - 0.10]) {
    lBox([balW, 0.12, 0.12], [0, y2 + railH, sz], cMat);
    lBox([balW - 0.16, 0.32, 0.07], [0, y2 + 0.30, sz], cMat);
  }
  for (const sx of [-balW * 0.5 + 0.10, balW * 0.5 - 0.10]) {
    lBox([0.12, 0.12, balD], [sx, y2 + railH, 0], cMat);
    lBox([0.07, 0.32, balD - 0.16], [sx, y2 + 0.30, 0], cMat);
  }
  for (const sx of [-balW * 0.5 + 0.10, 0, balW * 0.5 - 0.10]) {
    for (const sz of [-balD * 0.5 + 0.10, 0, balD * 0.5 - 0.10]) {
      if (sx === 0 && sz === 0) continue;
      lBox([0.14, railH + 0.16, 0.14], [sx, y2 + (railH + 0.16) * 0.5, sz], tMat);
    }
  }

  // 二层核心箭楼墙体、朱漆明柱与四面雕花格扇明窗
  const floor2Y = y2 + 0.11;
  lBox([w2 - 0.32, h2, d2 - 0.32], [0, floor2Y + h2 * 0.5, 0], uMat);
  const colGeo2 = new THREE.CylinderGeometry(0.125, 0.14, h2, 8);
  const cols2X = Math.max(3, Math.round(w2 / 2.6) + 1);
  const cols2Z = Math.max(3, Math.round(d2 / 2.6) + 1);
  for (let ix = 0; ix < cols2X; ix++) {
    const px = -w2 * 0.5 + 0.14 + (ix / (cols2X - 1)) * (w2 - 0.28);
    for (const pz of [-d2 * 0.5 + 0.14, d2 * 0.5 - 0.14]) {
      addLocalMesh(colGeo2, cMat, [px, floor2Y + h2 * 0.5, pz]);
    }
  }
  for (let iz = 1; iz < cols2Z - 1; iz++) {
    const pz = -d2 * 0.5 + 0.14 + (iz / (cols2Z - 1)) * (d2 - 0.28);
    for (const px of [-w2 * 0.5 + 0.14, w2 * 0.5 - 0.14]) {
      addLocalMesh(colGeo2, cMat, [px, floor2Y + h2 * 0.5, pz]);
    }
  }

  const win2CountX = w2 >= 7.5 ? 3 : 2;
  for (let k = 0; k < win2CountX; k++) {
    const wxOff = (k - (win2CountX - 1) * 0.5) * (w2 / (win2CountX + 0.4));
    const winW = Math.min(1.65, w2 / (win2CountX + 0.9));
    addMullionedWindowOrDoor(g, { width: winW, height: 1.38, pos: [wxOff, floor2Y + h2 * 0.52, d2 * 0.5 - 0.12], rotY: 0, isDoor: false, bays: 3 });
    addMullionedWindowOrDoor(g, { width: winW, height: 1.38, pos: [wxOff, floor2Y + h2 * 0.52, -d2 * 0.5 + 0.12], rotY: Math.PI, isDoor: false, bays: 3 });
  }
  const win2CountZ = d2 >= 7.5 ? 3 : 2;
  for (let k = 0; k < win2CountZ; k++) {
    const wzOff = (k - (win2CountZ - 1) * 0.5) * (d2 / (win2CountZ + 0.4));
    const winW = Math.min(1.65, d2 / (win2CountZ + 0.9));
    addMullionedWindowOrDoor(g, { width: winW, height: 1.38, pos: [w2 * 0.5 - 0.12, floor2Y + h2 * 0.52, wzOff], rotY: Math.PI * 0.5, isDoor: false, bays: 3 });
    addMullionedWindowOrDoor(g, { width: winW, height: 1.38, pos: [-w2 * 0.5 + 0.12, floor2Y + h2 * 0.52, wzOff], rotY: -Math.PI * 0.5, isDoor: false, bays: 3 });
  }

  if (plaqueMat) {
    for (const dir of plaqueSet) {
      if (dir === '+z' || dir === '-z') {
        lBox([2.45, 0.64, 0.14], [0, floor2Y + h2 - 0.28, (dir === '+z' ? 1 : -1) * (d2 * 0.5 + 0.08)], plaqueMat, dir === '-z' ? Math.PI : 0);
      } else {
        lBox([2.45, 0.64, 0.14], [(dir === '+x' ? 1 : -1) * (w2 * 0.5 + 0.08), floor2Y + h2 - 0.28, 0], plaqueMat, dir === '+x' ? Math.PI * 0.5 : -Math.PI * 0.5);
      }
    }
  }

  addDougongBracketRow(g, {
    width: w2 + 0.14,
    depth: d2 + 0.14,
    y: floor2Y + h2 + 0.04,
    countX: Math.max(4, cols2X + 1),
    countZ: Math.max(4, cols2Z + 1),
    scale: 0.84,
  });

  const roof2 = getCurvedXieshanRoofGeometries(w2 + 3.1, d2 + 3.1, 2.15);
  addLocalMesh(roof2.tileGeom, rMat, [0, floor2Y + h2 + 0.16, 0]);
  addLocalMesh(roof2.trimGeom, tMat, [0, floor2Y + h2 + 0.16, 0]);

  return g;
}
