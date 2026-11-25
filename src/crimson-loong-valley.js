import * as THREE from 'three/webgpu';
import { float, uv, texture } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createGoldenMistRibbonMaterial, buildSwirlingMistRibbonGeo } from './xianxia-gold-aura.js';
import { createInstancedParticleSprite } from './tsl/material-base.js';

const TAU = Math.PI * 2;
const LOOP_DURATION = 90.0; // 90秒五幕完整无缝循环演出

export const CRIMSON_LOONG_SPEC = Object.freeze({
  id: 'crimson-loong-valley',
  name: '丹枫赤龙谷',
  cx: 5380,
  cz: -1650,
  spireX: 5380,
  spireZ: -1665,
  spireHeight: 188,
  poolX: 5380,
  poolZ: -1512,
  loopDuration: LOOP_DURATION,
});

function smooth01(x) {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function ensureColoredNonIndexed(geometry, colorHex = 0xffffff, shadeFn = null) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position;
  const count = pos.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  const base = new THREE.Color(colorHex);
  const tmp = new THREE.Color();
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const f = shadeFn ? shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i), i) : 1.0;
    tmp.copy(base).multiplyScalar(f);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.dispose();
  return g;
}

function mergeParts(parts) {
  const valid = parts.filter(Boolean);
  const merged = mergeGeometries(valid, false);
  for (const p of valid) p.dispose();
  return merged;
}

function makeTubePart(pts, radii, radSegs = 8, tubSegs = 14, colorHex = 0xffffff, aspect = 1.0) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubSegs, false);
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= tubSegs; i++) {
    const t = i / tubSegs;
    const p = curve.getPoint(t);
    const scaled = t * (radii.length - 1);
    const idx = Math.min(radii.length - 2, Math.floor(scaled));
    const r = THREE.MathUtils.lerp(radii[idx], radii[idx + 1], scaled - idx);
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * TAU;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r * aspect;
      positions.push(
        p.x + n.x * ca + b.x * sa,
        p.y + n.y * ca + b.y * sa,
        p.z + n.z * ca + b.z * sa,
      );
      uvs.push(j / radSegs, t);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < tubSegs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureColoredNonIndexed(geo, colorHex);
}

function makeEllipsoidPart(scale, pos, colorHex, detail = 10, rot = null) {
  const g = new THREE.SphereGeometry(1, detail, Math.max(6, Math.round(detail * 0.75)));
  g.scale(...scale);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(...pos);
  return ensureColoredNonIndexed(g, colorHex);
}

// ============================================================================
// 1. 程序化重鳞叠甲纹理（鱼鳞排布背鳞 + 腹部横纹金甲鳞）
// ============================================================================
let cachedDragonScaleMaps = null;
function getDragonScaleMaps() {
  if (cachedDragonScaleMaps) return cachedDragonScaleMaps;
  const W = 256, H = 256;
  const colorData = new Uint8Array(W * H * 4);
  const bumpData = new Uint8Array(W * H * 4);

  for (let y = 0; y < H; y++) {
    const v = y / H; // 环向 0..1，腹部约在 v < 0.16 或 v > 0.84
    const isBelly = v < 0.16 || v > 0.84;
    for (let x = 0; x < W; x++) {
      const u = x / W; // 纵向沿脊柱
      let shade = 0.85;
      let height = 0.5;
      if (isBelly) {
        // 腹部宽阔横甲大鳞（龙腹蛇腹横纹）
        const seg = (u * 36) % 1;
        const groove = Math.smoothstep ? 0 : smooth01(Math.min(seg * 6, (1 - seg) * 5));
        const arch = Math.cos(((v < 0.5 ? v : 1 - v) / 0.16) * Math.PI * 0.45);
        height = groove * arch;
        shade = 0.78 + 0.28 * height;
      } else {
        // 背侧精密叠瓦状龙鳞（交错半圆菱鳞 + 边缘高光鳞脊）
        const row = Math.floor(u * 44);
        const fu = (u * 44) % 1;
        const fv = ((v * 22) + (row % 2) * 0.5) % 1;
        const dx = (fv - 0.5) * 1.95;
        const dy = fu * 1.35 - 0.15;
        const d = Math.hypot(dx, dy);
        const inside = 1 - smooth01((d - 0.68) / 0.24);
        const rim = Math.exp(-Math.pow((d - 0.62) / 0.12, 2)) * 0.35;
        height = THREE.MathUtils.clamp(inside * (1 - fu * 0.35) + rim, 0, 1);
        shade = 0.70 + 0.36 * height;
      }
      const idx = (y * W + x) * 4;
      const cByte = Math.round(THREE.MathUtils.clamp(shade, 0, 1.15) * 235);
      const bByte = Math.round(THREE.MathUtils.clamp(height, 0, 1) * 255);
      colorData[idx] = cByte;
      colorData[idx + 1] = cByte;
      colorData[idx + 2] = cByte;
      colorData[idx + 3] = 255;
      bumpData[idx] = bByte;
      bumpData[idx + 1] = bByte;
      bumpData[idx + 2] = bByte;
      bumpData[idx + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colorData, W, H, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 1);
  map.needsUpdate = true;

  const bumpMap = new THREE.DataTexture(bumpData, W, H, THREE.RGBAFormat);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 1);
  bumpMap.needsUpdate = true;

  cachedDragonScaleMaps = { map, bumpMap };
  return cachedDragonScaleMaps;
}

function makeRadialGlowTexture(innerRgba, midRgba) {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(dx, dy);
      const idx = (y * size + x) * 4;
      const core = Math.pow(Math.max(0, 1 - r / 0.36), 2.2);
      const halo = Math.pow(Math.max(0, 1 - r), 2.6);
      data[idx] = Math.min(255, Math.round(innerRgba[0] * core + midRgba[0] * halo));
      data[idx + 1] = Math.min(255, Math.round(innerRgba[1] * core + midRgba[1] * halo));
      data[idx + 2] = Math.min(255, Math.round(innerRgba[2] * core + midRgba[2] * halo));
      data[idx + 3] = Math.min(255, Math.round(innerRgba[3] * core + midRgba[3] * halo));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeMapleLeafSpriteTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 五裂红枫叶星瓣轮廓
      const lobe = 0.52 + 0.36 * Math.pow(Math.max(0, Math.cos(ang * 2.5 - 0.4)), 1.6);
      const alpha = r < lobe ? smooth01((lobe - r) / 0.18) : 0;
      const idx = (y * size + x) * 4;
      data[idx] = 245;
      data[idx + 1] = Math.round(62 + 48 * (1 - r));
      data[idx + 2] = 36;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 2. 喀斯特擎天盘龙孤峰与环渊石林峰丛构建（青绿赭石皴擦设色）
// ============================================================================
function buildKarstPeakGeometry({
  height = 180,
  baseRadiusX = 28,
  baseRadiusZ = 26,
  topRadius = 5.5,
  fluteCount = 11,
  fluteDepth = 0.16,
  twist = 0.65,
  seed = 1,
  spireStyle = false,
}) {
  const ySegs = spireStyle ? 56 : 34;
  const rSegs = spireStyle ? 34 : 26;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];

  const cBase = new THREE.Color(0x524536); // 赭墨崖脚
  const cMidGreen = new THREE.Color(0x3a6f5c); // 石绿山腰
  const cUpperBlue = new THREE.Color(0x2a667c); // 石青峭壁
  const cCrown = new THREE.Color(0x4b8772); // 苍翠峰顶
  const tmpC = new THREE.Color();

  for (let iy = 0; iy <= ySegs; iy++) {
    const v = iy / ySegs;
    const y = -4.0 + v * (height + 4.0);

    // 喀斯特峰柱轮廓：基座稳固，中腰陡直挺拔，上部层叠微鼓，绝顶奇崛收尖
    let taper;
    if (spireStyle) {
      const waist = 1.0 - 0.56 * Math.pow(v, 0.52);
      const ledges = 0.065 * Math.sin(v * Math.PI * 5.0 + seed) * (1 - v * 0.5);
      const summitCap = v > 0.90 ? Math.cos(((v - 0.90) / 0.10) * Math.PI * 0.48) : 1.0;
      taper = Math.max(0.04, (waist + ledges) * summitCap);
    } else {
      const dome = Math.pow(Math.max(0.02, 1 - Math.pow(v, 1.38)), 0.58);
      const stepLedge = 1 + 0.08 * Math.sin(v * Math.PI * 4.0 + seed * 1.7);
      taper = Math.max(0.03, dome * stepLedge);
    }

    const rx = THREE.MathUtils.lerp(topRadius, baseRadiusX, taper);
    const rz = THREE.MathUtils.lerp(topRadius * 0.92, baseRadiusZ, taper);
    const leanX = Math.sin(v * Math.PI * 1.4 + seed) * (spireStyle ? 2.2 : 3.4) * v;
    const leanZ = Math.cos(v * Math.PI * 1.1 + seed * 1.3) * (spireStyle ? 1.8 : 2.8) * v;

    for (let ir = 0; ir <= rSegs; ir++) {
      const u = ir / rSegs;
      const a = u * TAU;
      const fluteA = a * fluteCount + v * twist + seed * 2.1;
      // 斧劈皴与水蚀竖向石槽
      const flute = 1 - fluteDepth * (0.5 + 0.5 * Math.sin(fluteA)) * (0.35 + 0.65 * Math.sin(v * Math.PI));
      const cragNoise = 1 + 0.075 * Math.sin(a * 5 + v * 11 + seed * 3.7) + 0.045 * Math.cos(a * 13 - v * 19);
      const radScale = flute * cragNoise;

      const px = leanX + Math.cos(a) * rx * radScale;
      const pz = leanZ + Math.sin(a) * rz * radScale;
      positions.push(px, y, pz);
      uvs.push(u * 4, v * 6);

      // 宋代青绿山水矿物赋色
      if (v < 0.25) {
        tmpC.copy(cBase).lerp(cMidGreen, v / 0.25);
      } else if (v < 0.72) {
        tmpC.copy(cMidGreen).lerp(cUpperBlue, (v - 0.25) / 0.47);
      } else {
        tmpC.copy(cUpperBlue).lerp(cCrown, (v - 0.72) / 0.28);
      }
      const ridgeBright = 0.84 + 0.28 * (radScale - 0.85);
      tmpC.multiplyScalar(ridgeBright);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }

  const stride = rSegs + 1;
  for (let iy = 0; iy < ySegs; iy++) {
    for (let ir = 0; ir < rSegs; ir++) {
      const a = iy * stride + ir;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 3. 东方神龙精雕解剖结构构建（78节变形龙躯 + 52片火焰背鳍 + 开合龙首鹿角龙须 + 五爪四肢）
// ============================================================================
function createEasternLoongRig({
  name,
  isCrimson = true,
  bodyLength = 64,
  baseRadius = 1.18,
  scaleMaps,
}) {
  const group = new THREE.Group();
  group.name = name;

  const primaryHex = isCrimson ? 0xc81d18 : 0xeaf2f7;
  const darkBackHex = isCrimson ? 0x7e0d0c : 0x9fb8c8;
  const bellyGoldHex = isCrimson ? 0xe8b246 : 0xf7eed8;
  const hornHex = isCrimson ? 0xe4ad42 : 0xdbe8f0;
  const finHex = isCrimson ? 0xf05228 : 0xc6e4f2;
  const eyeGlowHex = isCrimson ? 0xffd84d : 0x8ef2ff;
  const maneHex = isCrimson ? 0xd9381e : 0xd8ecf6;

  // 3.1 连续可变形 78 环 × 18 段肌肉龙躯网格
  const STATIONS = 78;
  const RAD_SEGS = 18;
  const vertCount = STATIONS * (RAD_SEGS + 1);
  const bodyPositions = new Float32Array(vertCount * 3);
  const bodyNormals = new Float32Array(vertCount * 3);
  const bodyUvs = new Float32Array(vertCount * 2);
  const bodyColors = new Float32Array(vertCount * 3);
  const bodyIndices = [];

  const cBack = new THREE.Color(darkBackHex);
  const cFlank = new THREE.Color(primaryHex);
  const cBelly = new THREE.Color(bellyGoldHex);
  const tmpC = new THREE.Color();

  // 龙躯粗细解剖曲线：颈部修长劲健 -> 前胸饱满 -> 中躯流线 -> 尾部渐收有力
  const radiusProfile = new Float32Array(STATIONS);
  for (let i = 0; i < STATIONS; i++) {
    const u = i / (STATIONS - 1); // 0=颈接龙首, 1=尾尖
    let r;
    if (u < 0.08) {
      r = THREE.MathUtils.lerp(0.76, 0.88, u / 0.08);
    } else if (u < 0.26) {
      r = THREE.MathUtils.lerp(0.88, 1.06, smooth01((u - 0.08) / 0.18));
    } else if (u < 0.62) {
      r = THREE.MathUtils.lerp(1.06, 0.86, (u - 0.26) / 0.36);
    } else {
      r = 0.86 * Math.pow(Math.max(0.06, 1 - (u - 0.62) / 0.38), 0.78);
    }
    radiusProfile[i] = Math.max(0.10, r * baseRadius);

    for (let j = 0; j <= RAD_SEGS; j++) {
      const v = j / RAD_SEGS;
      const a = v * TAU; // a=0 为正背脊 (+N), a=PI 为正腹底 (-N)
      const dorsal = Math.cos(a); // +1 背脊, -1 腹底
      const vIdx = i * (RAD_SEGS + 1) + j;
      bodyUvs[vIdx * 2] = u * 3.2;
      bodyUvs[vIdx * 2 + 1] = ((v + 0.5) % 1);

      if (dorsal > 0.25) {
        tmpC.copy(cFlank).lerp(cBack, (dorsal - 0.25) / 0.75);
      } else if (dorsal > -0.35) {
        tmpC.copy(cBelly).lerp(cFlank, (dorsal + 0.35) / 0.60);
      } else {
        tmpC.copy(cBelly);
      }
      bodyColors[vIdx * 3] = tmpC.r;
      bodyColors[vIdx * 3 + 1] = tmpC.g;
      bodyColors[vIdx * 3 + 2] = tmpC.b;
    }
  }

  const stride = RAD_SEGS + 1;
  for (let i = 0; i < STATIONS - 1; i++) {
    for (let j = 0; j < RAD_SEGS; j++) {
      const a = i * stride + j;
      const b = a + stride;
      bodyIndices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  const bodyGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(bodyPositions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(bodyNormals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  bodyGeo.setAttribute('position', posAttr);
  bodyGeo.setAttribute('normal', normAttr);
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(bodyUvs, 2));
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(bodyColors, 3));
  bodyGeo.setIndex(bodyIndices);

  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: scaleMaps.map,
    bumpMap: scaleMaps.bumpMap,
    bumpScale: 0.14,
    roughness: isCrimson ? 0.36 : 0.30,
    metalness: isCrimson ? 0.28 : 0.22,
    emissive: isCrimson ? 0x3a0604 : 0x162836,
    emissiveIntensity: 0.28,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.frustumCulled = false;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 3.2 背脊 52 片后掠火焰龙鳍鬣（单批次 InstancedMesh）
  const FIN_COUNT = 52;
  const finShape = new THREE.Shape();
  finShape.moveTo(0, -0.05);
  finShape.quadraticCurveTo(0.18, 0.65, -0.58, 1.42);
  finShape.quadraticCurveTo(-0.32, 0.55, -0.62, -0.05);
  finShape.closePath();
  const finGeo = ensureColoredNonIndexed(
    new THREE.ExtrudeGeometry(finShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 }),
    finHex,
    (x, y) => 0.78 + 0.34 * Math.max(0, y / 1.42),
  );
  finGeo.translate(0, 0, -0.04);
  // 让鳍片在本地 +Z 为前、+Y 为背脊法向时向后 (-Z) 掠起：旋转 Y -90°
  finGeo.rotateY(-Math.PI * 0.5);

  const finMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.18,
    emissive: isCrimson ? 0x681408 : 0x24485c,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const finMesh = new THREE.InstancedMesh(finGeo, finMat, FIN_COUNT);
  finMesh.frustumCulled = false;
  finMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(finMesh);

  // 3.3 精雕东方神龙首（宽额眉弓、如意鼻吻、开合下颌獠牙、九似鹿角、颈圈火焰鬣、灵动长龙须）
  const headGroup = new THREE.Group();
  headGroup.name = `${name}-head`;
  const hs = baseRadius * 1.18;

  const upperHeadParts = [
    // 饱满颅顶与双隆龙额（头角峥嵘）
    makeEllipsoidPart([0.92 * hs, 0.78 * hs, 1.25 * hs], [0, 0.24 * hs, 0.35 * hs], primaryHex, 12),
    makeEllipsoidPart([0.46 * hs, 0.42 * hs, 0.62 * hs], [-0.42 * hs, 0.62 * hs, 0.55 * hs], primaryHex, 9, [0.15, 0, -0.25]),
    makeEllipsoidPart([0.46 * hs, 0.42 * hs, 0.62 * hs], [0.42 * hs, 0.62 * hs, 0.55 * hs], primaryHex, 9, [0.15, 0, 0.25]),
    // 修长上颌鼻梁与上翘如意鼻头
    makeTubePart([[0, 0.22 * hs, 0.85 * hs], [0, 0.18 * hs, 1.85 * hs], [0, 0.26 * hs, 2.65 * hs]], [0.76 * hs, 0.58 * hs, 0.52 * hs], 10, 8, primaryHex, 0.68),
    makeEllipsoidPart([0.62 * hs, 0.34 * hs, 0.48 * hs], [0, 0.34 * hs, 2.72 * hs], bellyGoldHex, 10),
    makeEllipsoidPart([0.22 * hs, 0.24 * hs, 0.26 * hs], [-0.36 * hs, 0.38 * hs, 2.66 * hs], darkBackHex, 8),
    makeEllipsoidPart([0.22 * hs, 0.24 * hs, 0.26 * hs], [0.36 * hs, 0.38 * hs, 2.66 * hs], darkBackHex, 8),
    // 怒张龙眉脊
    makeTubePart([[-0.28 * hs, 0.58 * hs, 1.25 * hs], [-0.72 * hs, 0.76 * hs, 0.82 * hs], [-0.96 * hs, 0.92 * hs, 0.22 * hs]], [0.14 * hs, 0.16 * hs, 0.06 * hs], 6, 7, hornHex),
    makeTubePart([[0.28 * hs, 0.58 * hs, 1.25 * hs], [0.72 * hs, 0.76 * hs, 0.82 * hs], [0.96 * hs, 0.92 * hs, 0.22 * hs]], [0.14 * hs, 0.16 * hs, 0.06 * hs], 6, 7, hornHex),
  ];

  // 左右九似分叉神鹿龙角（主干后掠高扬 + 三道分叉角枝）
  for (const side of [-1, 1]) {
    upperHeadParts.push(
      makeTubePart(
        [
          [side * 0.44 * hs, 0.72 * hs, 0.28 * hs],
          [side * 0.78 * hs, 1.45 * hs, -0.55 * hs],
          [side * 0.96 * hs, 2.18 * hs, -1.65 * hs],
          [side * 0.76 * hs, 2.75 * hs, -2.55 * hs],
        ],
        [0.19 * hs, 0.14 * hs, 0.10 * hs, 0.03 * hs],
        7,
        12,
        hornHex,
      ),
      makeTubePart(
        [[side * 0.68 * hs, 1.24 * hs, -0.28 * hs], [side * 0.98 * hs, 1.78 * hs, -0.05 * hs]],
        [0.10 * hs, 0.025 * hs],
        6,
        6,
        hornHex,
      ),
      makeTubePart(
        [[side * 0.88 * hs, 1.88 * hs, -1.18 * hs], [side * 1.24 * hs, 2.42 * hs, -1.32 * hs]],
        [0.09 * hs, 0.025 * hs],
        6,
        6,
        hornHex,
      ),
      makeTubePart(
        [[side * 0.86 * hs, 2.28 * hs, -1.82 * hs], [side * 0.48 * hs, 2.78 * hs, -2.02 * hs]],
        [0.08 * hs, 0.022 * hs],
        5,
        5,
        hornHex,
      ),
      // 龙耳
      makeTubePart(
        [[side * 0.78 * hs, 0.42 * hs, 0.05 * hs], [side * 1.26 * hs, 0.68 * hs, -0.58 * hs]],
        [0.16 * hs, 0.03 * hs],
        6,
        5,
        primaryHex,
        0.52,
      ),
    );
    // 上颌巨型弯刀龙牙 + 排齿
    upperHeadParts.push(
      makeTubePart(
        [[side * 0.42 * hs, 0.08 * hs, 2.28 * hs], [side * 0.46 * hs, -0.36 * hs, 2.38 * hs]],
        [0.095 * hs, 0.015 * hs],
        6,
        5,
        0xfaf4e4,
      ),
    );
    for (let t = 0; t < 4; t++) {
      upperHeadParts.push(
        makeTubePart(
          [[side * 0.44 * hs, 0.06 * hs, (1.25 + t * 0.24) * hs], [side * 0.45 * hs, -0.18 * hs, (1.27 + t * 0.24) * hs]],
          [0.052 * hs, 0.012 * hs],
          5,
          3,
          0xf5efe0,
        ),
      );
    }
  }

  // 颈后放射火焰龙鬃（10 簇后掠鬃毛）
  for (let m = 0; m < 10; m++) {
    const ma = -Math.PI * 0.75 + (m / 9) * Math.PI * 1.5;
    const sx = Math.sin(ma) * 0.85 * hs;
    const sy = Math.cos(ma) * 0.72 * hs + 0.16 * hs;
    upperHeadParts.push(
      makeTubePart(
        [[sx, sy, -0.15 * hs], [sx * 1.48, sy * 1.38 + 0.18 * hs, -1.15 * hs], [sx * 1.62, sy * 1.52 + 0.30 * hs, -1.95 * hs]],
        [0.15 * hs, 0.10 * hs, 0.02 * hs],
        5,
        6,
        maneHex,
      ),
    );
  }

  const headSolidMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.24,
    emissive: isCrimson ? 0x420804 : 0x182e3d,
    emissiveIntensity: 0.30,
  });
  const upperHeadMesh = new THREE.Mesh(mergeParts(upperHeadParts), headSolidMat);
  upperHeadMesh.castShadow = true;
  headGroup.add(upperHeadMesh);

  // 璀璨发光龙目
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeGlowHex });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.19 * hs, 10, 8), eyeMat);
    eye.position.set(side * 0.64 * hs, 0.42 * hs, 1.06 * hs);
    headGroup.add(eye);
  }

  // 可张合咆哮下颌（jawPivot）
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.06 * hs, 0.52 * hs);
  const jawParts = [
    makeTubePart([[0, -0.08 * hs, 0], [0, -0.14 * hs, 1.15 * hs], [0, -0.06 * hs, 2.02 * hs]], [0.62 * hs, 0.46 * hs, 0.36 * hs], 9, 8, bellyGoldHex, 0.56),
    // 绛红龙舌
    makeTubePart([[0, 0.02 * hs, 0.35 * hs], [0, 0.04 * hs, 1.35 * hs], [0, 0.10 * hs, 1.92 * hs]], [0.32 * hs, 0.24 * hs, 0.08 * hs], 7, 6, 0xc82428, 0.38),
  ];
  for (const side of [-1, 1]) {
    jawParts.push(
      makeTubePart([[side * 0.34 * hs, 0.02 * hs, 1.78 * hs], [side * 0.36 * hs, 0.38 * hs, 1.86 * hs]], [0.082 * hs, 0.014 * hs], 5, 4, 0xfaf4e4),
      // 颔下飘髯
      makeTubePart([[side * 0.24 * hs, -0.20 * hs, 1.55 * hs], [side * 0.38 * hs, -0.68 * hs, 0.95 * hs]], [0.08 * hs, 0.015 * hs], 5, 5, maneHex),
    );
  }
  const jawMesh = new THREE.Mesh(mergeParts(jawParts), headSolidMat);
  jawPivot.add(jawMesh);
  headGroup.add(jawPivot);

  // 动态飘逸双长龙须（左右各一，随时间柔波摆动）
  const whiskers = [];
  for (const side of [-1, 1]) {
    const wGeo = makeTubePart(
      [
        [0, 0, 0],
        [side * 0.85 * hs, 0.12 * hs, -0.85 * hs],
        [side * 1.65 * hs, -0.18 * hs, -2.35 * hs],
        [side * 2.15 * hs, 0.25 * hs, -4.10 * hs],
      ],
      [0.065 * hs, 0.045 * hs, 0.028 * hs, 0.008 * hs],
      5,
      12,
      hornHex,
    );
    const wMesh = new THREE.Mesh(wGeo, headSolidMat);
    wMesh.position.set(side * 0.46 * hs, 0.28 * hs, 2.48 * hs);
    headGroup.add(wMesh);
    whiskers.push({ mesh: wMesh, side });
  }
  group.add(headGroup);

  // 3.4 龙尾火焰尾帚（挂接在末节 u=1.0）
  const tailGroup = new THREE.Group();
  const tailParts = [];
  for (let f = 0; f < 7; f++) {
    const ang = ((f - 3) / 3) * 0.65;
    tailParts.push(
      makeTubePart(
        [
          [0, 0, 0],
          [Math.sin(ang) * 0.55 * hs, Math.cos(ang) * 0.28 * hs, -1.65 * hs],
          [Math.sin(ang) * 0.92 * hs, Math.cos(ang) * 0.46 * hs, -3.45 * hs],
        ],
        [0.16 * hs, 0.12 * hs, 0.015 * hs],
        6,
        8,
        maneHex,
      ),
    );
  }
  tailGroup.add(new THREE.Mesh(mergeParts(tailParts), finMat));
  group.add(tailGroup);

  // 3.5 四肢五爪神龙利爪（前肢 u=0.19，后肢 u=0.56，左右对称）
  const buildClawLimb = side => {
    const ls = baseRadius * 1.05;
    const parts = [
      // 虬结肩臂大腿 + 肘火焰毛 + 前臂腕掌
      makeTubePart(
        [
          [0, 0, 0],
          [side * 1.05 * ls, -0.78 * ls, -0.35 * ls],
          [side * 1.28 * ls, -1.56 * ls, 0.38 * ls],
          [side * 1.15 * ls, -2.05 * ls, 0.92 * ls],
        ],
        [0.46 * ls, 0.34 * ls, 0.25 * ls, 0.22 * ls],
        8,
        10,
        primaryHex,
      ),
      // 肘部后掠金焰鬣
      makeTubePart(
        [[side * 1.05 * ls, -0.82 * ls, -0.38 * ls], [side * 1.32 * ls, -0.72 * ls, -1.35 * ls]],
        [0.15 * ls, 0.02 * ls],
        5,
        5,
        maneHex,
      ),
    ];
    // 怒张五爪金钩（前四趾 + 内侧拇爪）
    for (let c = 0; c < 5; c++) {
      const spread = (c - 2) * 0.34;
      const cx0 = side * 1.15 * ls + Math.sin(spread) * 0.16 * ls;
      const cy0 = -2.05 * ls;
      const cz0 = 0.92 * ls + Math.cos(spread) * 0.12 * ls;
      const dx = Math.sin(spread) * 0.62 * ls;
      const dz = Math.cos(spread) * 0.68 * ls;
      parts.push(
        makeTubePart(
          [
            [cx0, cy0, cz0],
            [cx0 + dx * 0.65, cy0 - 0.12 * ls, cz0 + dz * 0.65],
            [cx0 + dx, cy0 - 0.42 * ls, cz0 + dz * 0.88],
          ],
          [0.095 * ls, 0.068 * ls, 0.015 * ls],
          6,
          6,
          hornHex,
        ),
      );
    }
    const limbGroup = new THREE.Group();
    const limbMesh = new THREE.Mesh(mergeParts(parts), headSolidMat);
    limbMesh.castShadow = true;
    limbGroup.add(limbMesh);
    group.add(limbGroup);
    return limbGroup;
  };

  const limbs = [
    { group: buildClawLimb(-1), stationIdx: 14, side: -1, isFore: true },
    { group: buildClawLimb(1), stationIdx: 14, side: 1, isFore: true },
    { group: buildClawLimb(-1), stationIdx: 43, side: -1, isFore: false },
    { group: buildClawLimb(1), stationIdx: 43, side: 1, isFore: false },
  ];

  // 预分配每帧平行输运标架缓存，零 GC 分配
  const spinePts = Array.from({ length: STATIONS }, () => new THREE.Vector3());
  const tangents = Array.from({ length: STATIONS }, () => new THREE.Vector3());
  const normals = Array.from({ length: STATIONS }, () => new THREE.Vector3());
  const binormals = Array.from({ length: STATIONS }, () => new THREE.Vector3());
  const worldUp = new THREE.Vector3(0, 1, 0);
  const spireAxis = new THREE.Vector3(CRIMSON_LOONG_SPEC.spireX, 0, CRIMSON_LOONG_SPEC.spireZ);
  const tmpV1 = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const basisMat = new THREE.Matrix4();

  function updateAlongCurve(closedCurve, totalCurveLen, uHead, phaseTime, roarOpen = 0, waveAmp = 1.0, coilBlend = 0.0) {
    const bodyArcFrac = bodyLength / totalCurveLen;

    // 1. 按精确弧长采样 78 节脊柱中心点
    for (let i = 0; i < STATIONS; i++) {
      const frac = i / (STATIONS - 1);
      const u = (((uHead - frac * bodyArcFrac) % 1) + 1) % 1;
      closedCurve.getPointAt(u, spinePts[i]);
    }

    // 2. 计算切向与无扭转平行输运法向标架
    for (let i = 0; i < STATIONS; i++) {
      if (i === 0) {
        const uAhead = (((uHead + 0.0025) % 1) + 1) % 1;
        closedCurve.getPointAt(uAhead, tmpV1);
        tangents[0].subVectors(tmpV1, spinePts[1]).normalize();
      } else if (i === STATIONS - 1) {
        tangents[i].subVectors(spinePts[i - 1], spinePts[i]).normalize();
      } else {
        tangents[i].subVectors(spinePts[i - 1], spinePts[i + 1]).normalize();
      }
      if (tangents[i].lengthSq() < 1e-6) tangents[i].set(0, 0, 1);
    }

    // 首节法向：飞行时背朝天顶，盘柱时背朝峰外侧+天顶，避免垂直俯冲翻转
    tmpV1.copy(worldUp);
    if (coilBlend > 0.01) {
      tmpV2.set(spinePts[0].x - spireAxis.x, 0.35, spinePts[0].z - spireAxis.z).normalize();
      tmpV1.lerp(tmpV2, coilBlend * 0.72).normalize();
    }
    if (Math.abs(tangents[0].dot(tmpV1)) > 0.94) {
      tmpV1.set(0, 0, 1);
    }
    binormals[0].crossVectors(tangents[0], tmpV1).normalize();
    normals[0].crossVectors(binormals[0], tangents[0]).normalize();

    for (let i = 1; i < STATIONS; i++) {
      // 平行输运上一节法向并轻微向自然天顶/峰外回正，彻底杜绝躯干麻花翻转
      normals[i].copy(normals[i - 1]);
      normals[i].addScaledVector(tangents[i], -normals[i].dot(tangents[i]));
      if (normals[i].lengthSq() < 1e-5) {
        normals[i].set(0, 1, 0);
      } else {
        normals[i].normalize();
      }
      // 柔和重力背向稳固
      tmpV2.copy(worldUp);
      if (coilBlend > 0.05) {
        tmpV1.set(spinePts[i].x - spireAxis.x, 0.45, spinePts[i].z - spireAxis.z).normalize();
        tmpV2.lerp(tmpV1, coilBlend * 0.65).normalize();
      }
      tmpV2.addScaledVector(tangents[i], -tmpV2.dot(tangents[i]));
      if (tmpV2.lengthSq() > 0.08) {
        tmpV2.normalize();
        normals[i].lerp(tmpV2, 0.08).normalize();
      }
      binormals[i].crossVectors(tangents[i], normals[i]).normalize();
    }

    // 叠加游龙行进次级 S 波摆动（头颈与盘柱时收敛，飞天时舒展矫健）
    for (let i = 0; i < STATIONS; i++) {
      const frac = i / (STATIONS - 1);
      const env = Math.sin(frac * Math.PI) * smooth01(frac / 0.12) * waveAmp;
      const sway = Math.sin(frac * 14.5 - phaseTime * 5.8) * (1.15 * baseRadius) * env;
      const vertBob = Math.cos(frac * 11.0 - phaseTime * 5.8) * (0.38 * baseRadius) * env;
      spinePts[i].addScaledVector(binormals[i], sway);
      spinePts[i].addScaledVector(normals[i], vertBob);
    }

    // 3. 写入 78×19 龙躯顶点与解析法线
    for (let i = 0; i < STATIONS; i++) {
      const p = spinePts[i];
      const N = normals[i];
      const B = binormals[i];
      const r = radiusProfile[i];
      for (let j = 0; j <= RAD_SEGS; j++) {
        const a = (j / RAD_SEGS) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const rx = r * 1.04 * sa;
        const ry = r * (ca >= 0 ? 0.96 : 0.86) * ca;
        const nx = B.x * sa + N.x * ca;
        const ny = B.y * sa + N.y * ca;
        const nz = B.z * sa + N.z * ca;
        const nLen = Math.hypot(nx, ny, nz) || 1;

        const vIdx = (i * stride + j) * 3;
        bodyPositions[vIdx] = p.x + B.x * rx + N.x * ry;
        bodyPositions[vIdx + 1] = p.y + B.y * rx + N.y * ry;
        bodyPositions[vIdx + 2] = p.z + B.z * rx + N.z * ry;
        bodyNormals[vIdx] = nx / nLen;
        bodyNormals[vIdx + 1] = ny / nLen;
        bodyNormals[vIdx + 2] = nz / nLen;
      }
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    // 4. 更新 52 片火焰背鳍 InstancedMesh
    for (let f = 0; f < FIN_COUNT; f++) {
      const fFrac = 0.04 + (f / (FIN_COUNT - 1)) * 0.88;
      const sFloat = fFrac * (STATIONS - 1);
      const i0 = Math.min(STATIONS - 2, Math.floor(sFloat));
      const alpha = sFloat - i0;
      tmpV1.lerpVectors(spinePts[i0], spinePts[i0 + 1], alpha);
      const r = THREE.MathUtils.lerp(radiusProfile[i0], radiusProfile[i0 + 1], alpha);
      const N = normals[i0];
      const B = binormals[i0];
      const T = tangents[i0];
      tmpV1.addScaledVector(N, r * 0.86);

      const finScale = r * (0.95 + 0.35 * Math.sin(fFrac * Math.PI));
      basisMat.makeBasis(B, N, T);
      mat4.copy(basisMat);
      mat4.scale(tmpV2.set(finScale, finScale, finScale));
      mat4.setPosition(tmpV1);
      finMesh.setMatrixAt(f, mat4);
    }
    finMesh.instanceMatrix.needsUpdate = true;

    // 5. 定位龙首、开合下颌、龙须飘舞与龙尾帚
    basisMat.makeBasis(binormals[0], normals[0], tangents[0]);
    headGroup.position.copy(spinePts[0]);
    headGroup.quaternion.setFromRotationMatrix(basisMat);
    jawPivot.rotation.x = 0.08 + roarOpen * 0.52;
    for (const w of whiskers) {
      w.mesh.rotation.y = w.side * (0.14 + 0.16 * Math.sin(phaseTime * 6.4 + w.side));
      w.mesh.rotation.x = 0.10 * Math.cos(phaseTime * 5.1 + w.side * 1.4);
    }

    const last = STATIONS - 1;
    basisMat.makeBasis(binormals[last], normals[last], tangents[last]);
    tailGroup.position.copy(spinePts[last]);
    tailGroup.quaternion.setFromRotationMatrix(basisMat);

    // 6. 定位四只五爪龙足（随飞行张合或抱柱）
    for (const limb of limbs) {
      const idx = limb.stationIdx;
      basisMat.makeBasis(binormals[idx], normals[idx], tangents[idx]);
      limb.group.position.copy(spinePts[idx]);
      limb.group.quaternion.setFromRotationMatrix(basisMat);
      const strideSwing = Math.sin(phaseTime * 3.8 + (limb.isFore ? 0 : 2.1) + limb.side * 0.6) * 0.18 * (1 - coilBlend * 0.6);
      limb.group.rotateX(strideSwing - (1 - coilBlend) * 0.22);
    }

    return spinePts[0];
  }

  return {
    group,
    headGroup,
    spinePts,
    updateAlongCurve,
  };
}

// ============================================================================
// 4. 创建「丹枫赤龙谷」完整奇观场景与 90 秒「赤白双龙戏珠」五幕演出
// ============================================================================
export function createCrimsonLoongValley({
  root: worldRoot,
  mats,
  groundAt,
  colliders = [],
  buildings = [],
  detailScale = 1,
  builders: { box, beam, roof, consolidate },
}) {
  const { cx, cz, spireX, spireZ, spireHeight, poolX, poolZ } = CRIMSON_LOONG_SPEC;

  const root = new THREE.Group();
  root.name = 'crimson-loong-valley';
  worldRoot.add(root);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'crimson-loong-static';
  root.add(staticGroup);

  const dynamicExclusions = [];
  const placedSites = [
    {
      name: '丹枫赤龙谷',
      kind: 'crimsonLoong',
      type: 'wonder',
      x: cx,
      z: cz,
      radius: 260,
    },
  ];

  // --------------------------------------------------------------------------
  // A. 擎天盘龙孤峰 + 八峰环渊喀斯特峰丛 + 天门飞虹石梁
  // --------------------------------------------------------------------------
  const karstMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: mats.mountain?.map ?? null,
    bumpMap: mats.mountain?.bumpMap ?? null,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.02,
  });

  const addPeak = (px, pz, spec) => {
    const geo = buildKarstPeakGeometry(spec);
    const m = new THREE.Mesh(geo, karstMat);
    m.position.set(px, 0, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    staticGroup.add(m);

    // 注册飞行防穿模山体碰撞体（严格遵循 Simulation mountain 碰撞协议）
    colliders.push({
      type: 'mountain',
      x: px,
      z: pz,
      rx: spec.baseRadiusX * 0.88,
      rz: spec.baseRadiusZ * 0.88,
      base: -4,
      height: spec.height,
      profilePower: spec.spireStyle ? 1.75 : 1.35,
    });
    groundAt?.collisionGuard?.registerObstacle?.({
      x: px,
      z: pz,
      width: spec.baseRadiusX * 1.55,
      depth: spec.baseRadiusZ * 1.55,
      yaw: 0,
      kind: 'karst-peak',
    });
    return m;
  };

  // 1) 中央 188m 擎天盘龙孤峰
  addPeak(spireX, spireZ, {
    height: spireHeight,
    baseRadiusX: 25,
    baseRadiusZ: 24,
    topRadius: 5.4,
    fluteCount: 12,
    fluteDepth: 0.16,
    twist: 0.82,
    seed: 11,
    spireStyle: true,
  });

  // 2) 环绕潜龙渊的八座奇崛喀斯特石峰与红枫洲渚石台
  const surroundingPeaks = [
    // 西悬殿巨崖（承托观龙丹阙 y=52m）
    { x: cx - 118, z: cz + 32, height: 118, baseRadiusX: 44, baseRadiusZ: 38, topRadius: 12, fluteCount: 10, fluteDepth: 0.13, twist: 0.35, seed: 21 },
    // 东飞阁巨崖（承托栖霞飞阁 y=58m）
    { x: cx + 118, z: cz + 42, height: 124, baseRadiusX: 42, baseRadiusZ: 38, topRadius: 11, fluteCount: 10, fluteDepth: 0.14, twist: -0.35, seed: 33 },
    // 西北与东北镇谷双剑峰
    { x: cx - 94, z: cz - 122, height: 152, baseRadiusX: 34, baseRadiusZ: 32, topRadius: 7.5, fluteCount: 11, fluteDepth: 0.15, twist: 0.5, seed: 47, spireStyle: true },
    { x: cx + 96, z: cz - 118, height: 158, baseRadiusX: 36, baseRadiusZ: 32, topRadius: 7.8, fluteCount: 11, fluteDepth: 0.15, twist: -0.48, seed: 59, spireStyle: true },
    // 北屏主障峰
    { x: cx + 4, z: cz - 168, height: 170, baseRadiusX: 52, baseRadiusZ: 38, topRadius: 14, fluteCount: 12, fluteDepth: 0.13, twist: 0.25, seed: 71 },
    // 潜龙渊东西两侧临水丹枫矮石洲（供红枫林临水倒映）
    { x: cx - 86, z: poolZ + 22, height: 24, baseRadiusX: 36, baseRadiusZ: 26, topRadius: 18, fluteCount: 8, fluteDepth: 0.08, twist: 0.1, seed: 83 },
    { x: cx + 88, z: poolZ + 24, height: 26, baseRadiusX: 36, baseRadiusZ: 26, topRadius: 18, fluteCount: 8, fluteDepth: 0.08, twist: -0.1, seed: 97 },
    // 南屏锁谷三座千仞奇峰（与外围青绿崇山无缝衔接，将潜龙深潭完整合围于四面群山之中！）
    { x: cx - 74, z: poolZ + 96, height: 136, baseRadiusX: 40, baseRadiusZ: 34, topRadius: 10, fluteCount: 10, fluteDepth: 0.14, twist: 0.32, seed: 109, spireStyle: true },
    { x: cx + 6, z: poolZ + 112, height: 148, baseRadiusX: 46, baseRadiusZ: 36, topRadius: 12, fluteCount: 11, fluteDepth: 0.14, twist: -0.24, seed: 127 },
    { x: cx + 78, z: poolZ + 94, height: 132, baseRadiusX: 38, baseRadiusZ: 34, topRadius: 9.5, fluteCount: 10, fluteDepth: 0.14, twist: -0.34, seed: 139, spireStyle: true },
  ];
  for (const p of surroundingPeaks) addPeak(p.x, p.z, p);

  // 3) 天门飞虹天然石拱梁（横跨东北剑峰与盘龙孤峰北翼，双龙可穿拱腾跃！）
  const archGeo = makeTubePart(
    [
      [spireX + 16, 74, spireZ - 10],
      [cx + 52, 108, cz - 62],
      [cx + 88, 78, cz - 108],
    ],
    [5.8, 3.6, 5.6],
    10,
    20,
    0x3b6e68,
    0.72,
  );
  const archMesh = new THREE.Mesh(archGeo, karstMat);
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  staticGroup.add(archMesh);

  // --------------------------------------------------------------------------
  // B. 朱漆悬空丹阙飞阁（西崖「观龙丹阙」+ 东崖「栖霞飞阁」+ 悬挑木栈道与宫灯）
  // --------------------------------------------------------------------------
  const vermilionMat = new THREE.MeshStandardMaterial({ color: 0x9c281e, roughness: 0.68 });
  const darkLacquerMat = new THREE.MeshStandardMaterial({ color: 0x42241b, roughness: 0.78 });
  const whiteJadeStoneMat = new THREE.MeshStandardMaterial({ color: 0xdad5c6, roughness: 0.82 });
  const glazedGoldRoofMat = new THREE.MeshStandardMaterial({ color: 0x2c4a52, roughness: 0.56, metalness: 0.14, side: THREE.DoubleSide });
  const goldOrnamentMat = new THREE.MeshStandardMaterial({ color: 0xe2af42, roughness: 0.36, metalness: 0.55 });
  const hallWindowLitMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a6,
    emissive: 0xe68a28,
    emissiveIntensity: 0.72,
    roughness: 0.48,
  });
  const lanternSilkMat = new THREE.MeshStandardMaterial({
    color: 0xff5a36,
    emissive: 0xd93818,
    emissiveIntensity: 0.85,
    roughness: 0.45,
  });

  const buildCliffsidePalace = ({ px, py, pz, yaw, width = 22, depth = 13, stories = 2 }) => {
    const g = new THREE.Group();
    g.position.set(px, py, pz);
    g.rotation.y = yaw;
    staticGroup.add(g);

    // 悬崖千钧插梁斜撑木托架 + 青白石须弥台基
    box(g, [width + 3.2, 2.2, depth + 3.2], [0, -1.1, 0], whiteJadeStoneMat);
    box(g, [width + 3.8, 0.38, depth + 3.8], [0, 0.05, 0], whiteJadeStoneMat);
    for (let ix = -width * 0.42; ix <= width * 0.42; ix += width * 0.28) {
      beam(g, [ix, -11.5, -depth * 0.36], [ix, -1.8, depth * 0.48], 0.28, darkLacquerMat);
      beam(g, [ix, -6.5, -depth * 0.42], [ix, -1.8, depth * 0.18], 0.24, vermilionMat);
      beam(g, [ix, -12.0, -depth * 0.35], [ix, 0, -depth * 0.35], 0.32, darkLacquerMat);
    }

    // 汉白玉勾栏望柱围栏
    const hw = width * 0.5 + 1.4, hd = depth * 0.5 + 1.4;
    box(g, [width + 2.8, 0.88, 0.22], [0, 0.58, hd], whiteJadeStoneMat);
    box(g, [0.22, 0.88, depth + 2.8], [-hw, 0.58, 0], whiteJadeStoneMat);
    box(g, [0.22, 0.88, depth + 2.8], [hw, 0.58, 0], whiteJadeStoneMat);

    // 多层朱漆廊柱、雕花格扇亮窗与重檐歇山飞檐
    let curY = 0.22;
    for (let s = 0; s < stories; s++) {
      const sScale = 1 - s * 0.14;
      const sw = width * sScale;
      const sd = depth * sScale;
      const sh = s === 0 ? 4.8 : 4.2;

      // 殿身暖光格扇窗芯 + 朱漆裙板额枋
      box(g, [sw - 1.6, sh - 0.5, sd - 1.6], [0, curY + sh * 0.5, 0], darkLacquerMat);
      box(g, [sw - 2.4, sh * 0.58, sd - 1.35], [0, curY + sh * 0.56, 0], hallWindowLitMat);
      box(g, [sw + 0.2, 0.42, sd + 0.2], [0, curY + sh - 0.22, 0], vermilionMat);

      // 四周朱漆廊柱
      const colsX = 5;
      for (let ci = 0; ci <= colsX; ci++) {
        const cxLocal = -sw * 0.5 + (ci / colsX) * sw;
        for (const czLocal of [-sd * 0.5, sd * 0.5]) {
          beam(g, [cxLocal, curY, czLocal], [cxLocal, curY + sh, czLocal], 0.22, vermilionMat);
        }
      }

      // 飞檐歇山顶 + 鎏金鸱吻宝顶（width >= 5.5 && depth >= 3.8 自动生成北宋九脊歇山反宇飞檐）
      roof(g, sw + 4.4, sd + 4.2, s === stories - 1 ? 3.4 : 2.3, [0, curY + sh + 0.1, 0], mats, glazedGoldRoofMat, darkLacquerMat);

      // 四角悬挂大红宫灯
      for (const lx of [-(sw * 0.5 + 1.6), sw * 0.5 + 1.6]) {
        for (const lz of [-(sd * 0.5 + 1.5), sd * 0.5 + 1.5]) {
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lanternSilkMat);
          lantern.scale.set(1, 1.28, 1);
          lantern.position.set(lx, curY + sh - 0.65, lz);
          g.add(lantern);
        }
      }

      curY += sh + 1.35;
    }

    // 殿脊中央鎏金宝珠刹顶
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8), goldOrnamentMat);
    finial.position.set(0, curY + 2.4, 0);
    g.add(finial);

    colliders.push({
      type: 'box',
      min: [px - width * 0.65, py - 8, pz - depth * 0.65],
      max: [px + width * 0.65, py + curY + 3, pz + depth * 0.65],
    });
  };

  // 西崖主殿「观龙丹阙」（正对盘龙孤峰与潜龙渊）
  buildCliffsidePalace({ px: cx - 94, py: 52, pz: cz + 34, yaw: Math.PI * 0.36, width: 24, depth: 14, stories: 2 });
  // 西崖副亭「听雷榭」
  buildCliffsidePalace({ px: cx - 82, py: 32, pz: cz + 68, yaw: Math.PI * 0.28, width: 12, depth: 10, stories: 1 });
  // 东崖飞阁「栖霞飞阁」
  buildCliffsidePalace({ px: cx + 96, py: 58, pz: cz + 42, yaw: -Math.PI * 0.38, width: 20, depth: 13, stories: 2 });

  // 合并所有奇峰与丹阙静态建筑网格（大幅压缩 Draw Calls！）
  consolidate(staticGroup, new Set());

  // --------------------------------------------------------------------------
  // C. 漫山霜叶丹枫林（280 株虬枝红枫，仅 2 Draw Calls！）+ 260 片随风飘舞红枫叶
  // --------------------------------------------------------------------------
  const mapleSpots = [];
  let mSeed = 918273;
  const mRand = () => {
    mSeed = (mSeed * 1664525 + 1013904223) >>> 0;
    return mSeed / 4294967296;
  };

  const mapleZones = [
    // 东西临水丹枫洲
    { cx: cx - 86, cz: poolZ + 22, rx: 30, rz: 20, baseY: 11, riseY: 13, count: 68 },
    { cx: cx + 88, cz: poolZ + 24, rx: 30, rz: 20, baseY: 12, riseY: 14, count: 68 },
    // 西崖丹阙与东崖飞阁山腰红枫林带
    { cx: cx - 112, cz: cz + 32, rx: 34, rz: 28, baseY: 28, riseY: 48, count: 52 },
    { cx: cx + 112, cz: cz + 40, rx: 34, rz: 28, baseY: 30, riseY: 50, count: 52 },
    // 北屏幽谷与盘龙孤峰崖壁斜逸古枫
    { cx: cx, cz: cz - 146, rx: 42, rz: 22, baseY: 24, riseY: 46, count: 32 },
    { cx: spireX, cz: spireZ, rx: 18, rz: 18, baseY: 18, riseY: 55, count: 16 },
    // 南屏锁谷奇峰山麓丹枫林带
    { cx: cx - 72, cz: poolZ + 88, rx: 32, rz: 20, baseY: 16, riseY: 36, count: 28 },
    { cx: cx + 74, cz: poolZ + 86, rx: 32, rz: 20, baseY: 16, riseY: 36, count: 28 },
  ];

  for (const z of mapleZones) {
    for (let i = 0; i < z.count; i++) {
      const a = mRand() * TAU;
      const rFrac = 0.22 + 0.78 * Math.sqrt(mRand());
      const tx = z.cx + Math.cos(a) * z.rx * rFrac;
      const tz = z.cz + Math.sin(a) * z.rz * rFrac;
      if (tz > -1385) continue;
      // 避开两座悬空殿堂正中地面
      if (Math.hypot(tx - (cx - 94), tz - (cz + 34)) < 15) continue;
      if (Math.hypot(tx - (cx + 96), tz - (cz + 42)) < 14) continue;
      const ty = z.baseY + (1 - rFrac * 0.72) * z.riseY + (mRand() - 0.5) * 4.5;
      mapleSpots.push({
        x: tx,
        y: Math.max(2.5, ty),
        z: tz,
        yaw: mRand() * TAU,
        scale: 0.92 + mRand() * 0.68,
        tintIdx: Math.floor(mRand() * 5),
      });
    }
  }

  // 虬曲苍黑古枫树干几何
  const trunkGeo = mergeParts([
    makeTubePart([[0, -1.8, 0], [0.15, 1.8, 0.1], [-0.25, 4.4, -0.15]], [0.46, 0.30, 0.15], 7, 8, 0x3b2a22),
    makeTubePart([[0.05, 2.2, 0.05], [1.45, 4.2, 0.65]], [0.20, 0.08], 6, 5, 0x3b2a22),
    makeTubePart([[-0.08, 2.6, -0.05], [-1.55, 4.5, -0.55]], [0.19, 0.08], 6, 5, 0x3b2a22),
  ]);
  // 层叠蓬松丹枫树冠几何
  const crownGeo = mergeParts([
    makeEllipsoidPart([2.8, 1.35, 2.6], [0, 4.8, 0], 0xffffff, 9),
    makeEllipsoidPart([2.1, 1.10, 2.0], [1.55, 4.3, 0.65], 0xf7eee8, 8),
    makeEllipsoidPart([2.1, 1.12, 2.0], [-1.60, 4.5, -0.55], 0xf2e6de, 8),
    makeEllipsoidPart([1.75, 1.05, 1.7], [0.25, 5.7, -0.35], 0xffffff, 8),
  ]);

  const trunkInst = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.90 }),
    mapleSpots.length,
  );
  const crownInst = new THREE.InstancedMesh(
    crownGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      emissive: 0x380804,
      emissiveIntensity: 0.18,
    }),
    mapleSpots.length,
  );
  trunkInst.castShadow = false;
  crownInst.castShadow = true;
  crownInst.receiveShadow = true;

  const MAPLE_PALETTE = [
    0xc9241b, // 朱砂正红
    0xe03c1f, // 丹橘霜红
    0xa41816, // 胭脂深绯
    0xe86420, // 琥珀金红
    0xd42c28, // 茜草绛红
  ];
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < mapleSpots.length; i++) {
    const ms = mapleSpots[i];
    dummy.position.set(ms.x, ms.y, ms.z);
    dummy.rotation.set(0, ms.yaw, 0);
    dummy.scale.setScalar(ms.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    crownInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(MAPLE_PALETTE[ms.tintIdx]);
    crownInst.setColorAt(i, tmpColor);
  }
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  root.add(trunkInst, crownInst);

  // 漫谷飞旋红枫落叶粒子（260 片）
  const LEAF_COUNT = 260;
  const leafSeeds = [];
  const leafPosArr = new Float32Array(LEAF_COUNT * 3);
  const leafColArr = new Float32Array(LEAF_COUNT * 3);
  for (let i = 0; i < LEAF_COUNT; i++) {
    const a = mRand() * TAU;
    const rad = 18 + mRand() * 145;
    leafSeeds.push({
      ang0: a,
      rad,
      y0: 8 + mRand() * 110,
      fallSpeed: 2.2 + mRand() * 2.4,
      swirlSpeed: 0.14 + mRand() * 0.18,
      phase: mRand() * TAU,
    });
    tmpColor.setHex(MAPLE_PALETTE[i % MAPLE_PALETTE.length]);
    leafColArr[i * 3] = tmpColor.r;
    leafColArr[i * 3 + 1] = tmpColor.g;
    leafColArr[i * 3 + 2] = tmpColor.b;
  }
  const mapleTex = makeMapleLeafSpriteTexture();
  const leafBuilt = createInstancedParticleSprite({
    count: LEAF_COUNT,
    positions: leafPosArr,
    dynamicPositions: true,
    extraAttributes: {
      aColor: { array: leafColArr, itemSize: 3, dynamic: false },
    },
    materialOptions: {
      sizeAttenuation: true,
      fog: true,
    },
    name: 'crimson-maple-leaf-swirl',
    buildNodes: ({ attrs }) => {
      const sample = texture(mapleTex, uv());
      return {
        positionNode: attrs.position,
        sizeNode: float(1.85),
        colorNode: attrs.aColor.mul(sample.rgb),
        opacityNode: sample.a,
      };
    },
  });
  const leafGeo = { attributes: { position: leafBuilt.attributes.position } };
  const leafPoints = leafBuilt.sprite;
  leafPoints.frustumCulled = false;
  root.add(leafPoints);
  dynamicExclusions.push(leafPoints);

  // --------------------------------------------------------------------------
  // D. 玄冥雷云天幕与裂空分叉紫金闪电（Act II 白龙破云核心视效）
  // --------------------------------------------------------------------------
  const stormGroup = new THREE.Group();
  stormGroup.position.set(cx, 198, cz + 35);
  root.add(stormGroup);
  dynamicExclusions.push(stormGroup);

  const cloudPuffParts = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const r = (i % 3) * 28 + 12;
    const sx = 28 + (i % 4) * 9;
    const sy = 10 + (i % 3) * 3.5;
    cloudPuffParts.push(
      makeEllipsoidPart(
        [sx, sy, sx * 0.85],
        [Math.cos(a) * r, (i % 2 === 0 ? 3 : -3), Math.sin(a) * r * 0.78],
        0x26303d,
        9,
      ),
    );
  }
  const stormCloudMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    emissive: 0x263858,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.90,
  });
  const stormCloudMesh = new THREE.Mesh(mergeParts(cloudPuffParts), stormCloudMat);
  stormGroup.add(stormCloudMesh);

  // 3 道分叉裂空闪电网格
  const lightningBolts = [];
  const boltMat = new THREE.MeshBasicMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let b = 0; b < 3; b++) {
    const ox = (b - 1) * 34;
    const oz = (b % 2 === 0 ? -12 : 14);
    const mainTrunk = [
      [ox, -2, oz],
      [ox + 6, -22, oz - 4],
      [ox - 5, -44, oz + 5],
      [ox + 8, -68, oz - 3],
      [ox - 3, -92, oz + 4],
    ];
    const branchA = [
      [ox - 5, -44, oz + 5],
      [ox - 19, -62, oz + 12],
      [ox - 26, -78, oz + 16],
    ];
    const boltGeo = mergeParts([
      makeTubePart(mainTrunk, [0.85, 0.65, 0.52, 0.36, 0.12], 5, 10, 0xffffff),
      makeTubePart(branchA, [0.45, 0.28, 0.08], 4, 6, 0xc8eeff),
    ]);
    const bolt = new THREE.Mesh(boltGeo, boltMat.clone());
    bolt.visible = false;
    stormGroup.add(bolt);
    lightningBolts.push(bolt);
  }

  // --------------------------------------------------------------------------
  // E. 潜龙渊破水巨浪水冠（3D Water-Crown Splash + 3 道扩散震波金白涟漪环）
  // --------------------------------------------------------------------------
  const splashGroup = new THREE.Group();
  splashGroup.position.set(poolX, 0.08, poolZ);
  root.add(splashGroup);
  dynamicExclusions.push(splashGroup);

  const crownProfile = [
    new THREE.Vector2(4.2, 0.0),
    new THREE.Vector2(6.8, 4.8),
    new THREE.Vector2(10.5, 11.5),
    new THREE.Vector2(14.2, 16.5),
  ];
  const splashCrownGeo = new THREE.LatheGeometry(crownProfile, 28);
  const cPos = splashCrownGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const py = cPos.getY(i);
    if (py > 8.0) {
      const ang = Math.atan2(cPos.getZ(i), cPos.getX(i));
      const spike = 1 + 0.32 * Math.sin(ang * 11) + 0.18 * Math.cos(ang * 17);
      cPos.setY(i, py * spike);
    }
  }
  splashCrownGeo.computeVertexNormals();
  const splashCrownMat = new THREE.MeshStandardMaterial({
    color: 0xf2fbff,
    emissive: 0x8cc8dc,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const splashCrownMesh = new THREE.Mesh(splashCrownGeo, splashCrownMat);
  splashCrownMesh.visible = false;
  splashGroup.add(splashCrownMesh);

  const shockRings = [];
  const ringGeo = new THREE.RingGeometry(0.82, 1.0, 40);
  ringGeo.rotateX(-Math.PI * 0.5);
  for (let r = 0; r < 3; r++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: r === 0 ? 0xfff0c2 : 0xdff6ff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rm = new THREE.Mesh(ringGeo, rMat);
    rm.position.y = 0.14 + r * 0.03;
    rm.visible = false;
    splashGroup.add(rm);
    shockRings.push(rm);
  }

  // --------------------------------------------------------------------------
  // F. 璀璨混元龙珠（赤金光核 + 双旋转金环 + 柔光光晕 + 流火光带尾迹）
  // --------------------------------------------------------------------------
  const pearlGroup = new THREE.Group();
  pearlGroup.name = 'crimson-loong-pearl';
  root.add(pearlGroup);
  dynamicExclusions.push(pearlGroup);

  const pearlCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc, transparent: true, opacity: 0.94 }),
  );
  const pearlMistRibbonMat = createGoldenMistRibbonMaterial({
    coreHex: 0xfff8de,
    mistHex: 0xffa834,
    opacity: 0.82,
    seed: 3.1,
  });
  const pearlRingA = new THREE.Mesh(
    buildSwirlingMistRibbonGeo({ radius: 2.55, heightSpan: 1.4, turns: 1.4, phase: 0, tiltX: 0.25, tiltZ: -0.2, halfWidth: 0.62 }),
    pearlMistRibbonMat,
  );
  const pearlRingB = new THREE.Mesh(
    buildSwirlingMistRibbonGeo({ radius: 2.35, heightSpan: 1.25, turns: 1.3, phase: Math.PI, tiltX: -0.35, tiltZ: 0.28, halfWidth: 0.52 }),
    pearlMistRibbonMat,
  );
  pearlRingB.rotation.x = Math.PI * 0.5;
  const pearlHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeRadialGlowTexture([255, 245, 195, 255], [255, 112, 32, 190]),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  pearlHalo.scale.set(16, 16, 1);
  pearlGroup.add(pearlCore, pearlRingA, pearlRingB, pearlHalo);

  // --------------------------------------------------------------------------
  // G. 构建赤龙（64m）与白龙（54m）及精确弧长闭合五幕轨迹
  // --------------------------------------------------------------------------
  const scaleMaps = getDragonScaleMaps();
  const crimsonLoong = createEasternLoongRig({
    name: 'crimson-loong',
    isCrimson: true,
    bodyLength: 64,
    baseRadius: 1.24,
    scaleMaps,
  });
  const whiteLoong = createEasternLoongRig({
    name: 'white-loong',
    isCrimson: false,
    bodyLength: 54,
    baseRadius: 1.06,
    scaleMaps,
  });
  root.add(crimsonLoong.group, whiteLoong.group);
  dynamicExclusions.push(crimsonLoong.group, whiteLoong.group);

  // 1) 赤龙闭合轨迹：
  //    前 10 个控制点沿盘龙孤峰（spireX=5380, spireZ=-1665）自 y=52m 螺旋缠绕 1.75 圈升至 y=144m！
  //    随后腾空扑向雷云、穿天门石拱、掠过观龙丹阙、与白龙双螺旋追珠、猛扎潜龙渊水底（y=-15m）、冲天破水螺旋升空，最后无缝回盘孤峰！
  const crimsonWaypoints = [];
  const COIL_STEPS = 10;
  for (let k = 0; k <= COIL_STEPS; k++) {
    const f = k / COIL_STEPS; // 0 -> 1 对应 y: 50 -> 144m，缠绕 1.75 圈
    const ang = -Math.PI * 0.5 + f * TAU * 1.75;
    const py = THREE.MathUtils.lerp(50, 144, f);
    // 贴合孤峰锥度外侧 +3.2m，绝不穿石，紧密盘绕
    const spireR = THREE.MathUtils.lerp(15.2, 8.8, f) + 2.8;
    crimsonWaypoints.push(new THREE.Vector3(
      spireX + Math.cos(ang) * spireR,
      py,
      spireZ + Math.sin(ang) * spireR,
    ));
  }
  crimsonWaypoints.push(
    // Act II: 昂首离峰，腾跃迎向雷云与白龙
    new THREE.Vector3(spireX + 12, 162, spireZ + 26),
    new THREE.Vector3(cx + 38, 174, cz + 38),
    new THREE.Vector3(cx + 66, 138, cz + 2),
    // Act III: 穿越天门飞虹石拱梁下方 -> 环绕西崖观龙丹阙 -> 东掠栖霞飞阁双龙戏珠
    new THREE.Vector3(cx + 48, 86, cz - 62),
    new THREE.Vector3(cx - 28, 96, cz - 98),
    new THREE.Vector3(cx - 72, 74, cz + 18),   // 紧掠观龙丹阙悬殿前空！
    new THREE.Vector3(cx - 32, 64, poolZ - 18),
    new THREE.Vector3(cx + 68, 82, cz + 36),   // 紧掠栖霞飞阁前空！
    new THREE.Vector3(cx + 42, 132, poolZ - 32),
    // Act IV: 高空翻身垂直俯冲扎入潜龙渊水心（poolX=5380, poolZ=-1512）！
    new THREE.Vector3(poolX + 8, 148, poolZ - 14),
    new THREE.Vector3(poolX + 4, 52, poolZ - 4),
    new THREE.Vector3(poolX, -15, poolZ + 2),  // 潜入深潭水下！
    new THREE.Vector3(poolX - 10, -18, poolZ - 12),
    // Act V: 自潜龙渊冲天破水螺旋腾空 -> 滑翔回落孤峰腰部衔接盘柱起点！
    new THREE.Vector3(poolX - 6, 46, poolZ - 8),
    new THREE.Vector3(poolX + 12, 126, poolZ - 26),
    new THREE.Vector3(cx - 34, 108, cz + 26),
    new THREE.Vector3(spireX - 24, 62, spireZ - 6),
  );
  const crimsonCurve = new THREE.CatmullRomCurve3(crimsonWaypoints, true, 'centripetal', 0.5);
  crimsonCurve.arcLengthDivisions = 1400;
  const crimsonTotalLen = crimsonCurve.getLength();

  // 测量第 COIL_STEPS 个控制点（孤峰顶 y=144m）对应的精确归一化弧长 uCoilTop
  let uCoilTop = 0.165;
  {
    const targetTop = crimsonWaypoints[COIL_STEPS];
    let bestD = Infinity;
    for (let s = 0; s <= 400; s++) {
      const u = s / 400;
      const d = crimsonCurve.getPointAt(u).distanceToSquared(targetTop);
      if (d < bestD) {
        bestD = d;
        uCoilTop = u;
      }
    }
  }

  // 2) 白龙闭合轨迹：
  //    Act I 隐于 204m 玄冥雷云深处盘旋蓄势 -> Act II 伴裂空闪电自雷云俯冲破云而出 ->
  //    Act III 与赤龙双螺旋交错追逐龙珠 -> Act IV 一同扎入潜龙渊 -> Act V 双龙交颈冲天破水直入雷云！
  const whiteWaypoints = [
    new THREE.Vector3(cx - 26, 204, cz + 24),
    new THREE.Vector3(cx + 24, 206, cz + 46),
    new THREE.Vector3(cx + 32, 198, cz + 18),
    // Act II: 破雷云俯冲而下
    new THREE.Vector3(cx - 18, 166, cz + 32),
    new THREE.Vector3(cx - 56, 118, cz + 12),
    // Act III: 与赤龙反向交错双螺旋戏珠
    new THREE.Vector3(cx - 38, 82, cz - 64),
    new THREE.Vector3(cx + 42, 92, cz - 86),
    new THREE.Vector3(cx + 72, 76, cz + 28),
    new THREE.Vector3(cx + 26, 62, poolZ - 16),
    new THREE.Vector3(cx - 66, 80, cz + 26),
    new THREE.Vector3(cx - 36, 128, poolZ - 28),
    // Act IV: 双龙齐扎潜龙渊
    new THREE.Vector3(poolX - 9, 142, poolZ - 12),
    new THREE.Vector3(poolX - 5, 48, poolZ - 2),
    new THREE.Vector3(poolX - 2, -14, poolZ + 4),
    new THREE.Vector3(poolX + 10, -17, poolZ - 10),
    // Act V: 双龙破水冲霄，白龙飞返雷云深处
    new THREE.Vector3(poolX + 7, 48, poolZ - 6),
    new THREE.Vector3(poolX - 14, 132, poolZ - 24),
    new THREE.Vector3(cx + 28, 178, cz + 38),
  ];
  const whiteCurve = new THREE.CatmullRomCurve3(whiteWaypoints, true, 'centripetal', 0.5);
  whiteCurve.arcLengthDivisions = 1200;
  const whiteTotalLen = whiteCurve.getLength();

  // 3) 构造严格 C1 光滑单调速度积分表 uOffset(t) ∈ [0, 1]，使得：
  //    - t ∈ [0, 16s]（Act I 孤峰盘龙）：赤龙几乎静盘于孤峰（仅极缓呼吸蠕动），全身 64m 完整缠绕孤峰！
  //    - t ∈ [16, 86s]（Act II~V 破云、戏珠、潜渊、冲霄）：畅快高速翱翔！
  //    - t ∈ [86, 90s]：顺滑减速归位至 uOffset(90) === 1.0，在 t=90->0 处位置与速度 100% 零接缝连续！
  const TABLE_N = 900;
  const crimsonUTable = new Float64Array(TABLE_N + 1);
  const whiteUTable = new Float64Array(TABLE_N + 1);
  {
    let sumC = 0;
    let sumW = 0;
    for (let i = 1; i <= TABLE_N; i++) {
      const t = ((i - 0.5) / TABLE_N) * LOOP_DURATION;
      // 赤龙速度权重：Act I (0..16s) 与末尾 (86..90s) 为 0.035 低速盘柱呼吸，其余时段为 1.0 全速游龙
      const launch = smooth01((t - 15.0) / 5.5);
      const settle = 1.0 - smooth01((t - 84.5) / 4.8);
      const wC = 0.032 + 0.968 * launch * settle;

      // 白龙速度权重：Act I 在雷云中缓游蓄势 (0.16)，18s 破云闪电俯冲加速至 1.0
      const wLaunch = smooth01((t - 16.5) / 4.5);
      const wSettle = 1.0 - smooth01((t - 85.0) / 4.5);
      const wW = 0.16 + 0.84 * wLaunch * wSettle;

      sumC += wC;
      sumW += wW;
      crimsonUTable[i] = sumC;
      whiteUTable[i] = sumW;
    }
    for (let i = 1; i <= TABLE_N; i++) {
      crimsonUTable[i] /= sumC;
      whiteUTable[i] /= sumW;
    }
  }

  function sampleSchedule(table, phaseSec) {
    const f = (phaseSec / LOOP_DURATION) * TABLE_N;
    const idx = Math.min(TABLE_N - 1, Math.max(0, Math.floor(f)));
    return THREE.MathUtils.lerp(table[idx], table[idx + 1], f - idx);
  }

  // 自动标定潜龙渊入水与破水精确时刻，驱动 3D 巨浪水冠与震波涟漪
  let diveTriggerPhase = 63.0;
  let eruptTriggerPhase = 73.5;
  {
    const pTest = new THREE.Vector3();
    let prevY = crimsonCurve.getPointAt(uCoilTop).y;
    for (let k = 1; k <= 900; k++) {
      const t = (k / 900) * LOOP_DURATION;
      const u = (uCoilTop + sampleSchedule(crimsonUTable, t)) % 1;
      crimsonCurve.getPointAt(u, pTest);
      if (prevY >= 2.0 && pTest.y < 2.0 && t > 45 && t < 75) {
        diveTriggerPhase = t;
      }
      if (prevY <= 0.0 && pTest.y > 0.0 && t > 65 && t < 86) {
        eruptTriggerPhase = t;
      }
      prevY = pTest.y;
    }
  }

  const tmpPearlA = new THREE.Vector3();
  const tmpPearlB = new THREE.Vector3();
  const tmpPoolIdle = new THREE.Vector3(poolX, 18, poolZ - 28);
  let elapsed = 0;
  let currentAct = 1;

  function applyChoreography(timeSec) {
    const phase = ((timeSec % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;

    if (phase < 18) currentAct = 1;
    else if (phase < 34) currentAct = 2;
    else if (phase < 58) currentAct = 3;
    else if (phase < 73) currentAct = 4;
    else currentAct = 5;

    const uCrimson = (uCoilTop + sampleSchedule(crimsonUTable, phase)) % 1;
    const uWhite = (0.10 + sampleSchedule(whiteUTable, phase)) % 1;

    // 盘柱混合系数：Act I (0..16s) 与归位尾声 (86..90s) 为 1，飞行时为 0
    const coilBlend = Math.max(
      1 - smooth01((phase - 14.5) / 5.0),
      smooth01((phase - 85.0) / 4.2),
    );
    const crimsonRoar =
      Math.max(
        Math.sin(THREE.MathUtils.clamp((phase - 5.5) / 4.5, 0, 1) * Math.PI) * 0.95,
        Math.sin(THREE.MathUtils.clamp((phase - 20.0) / 4.0, 0, 1) * Math.PI) * 0.85,
        Math.sin(THREE.MathUtils.clamp((phase - eruptTriggerPhase) / 4.2, 0, 1) * Math.PI) * 1.0,
      );
    const whiteRoar =
      Math.max(
        Math.sin(THREE.MathUtils.clamp((phase - 19.0) / 4.5, 0, 1) * Math.PI) * 0.95,
        Math.sin(THREE.MathUtils.clamp((phase - eruptTriggerPhase) / 4.2, 0, 1) * Math.PI) * 0.95,
      );

    const headC = crimsonLoong.updateAlongCurve(
      crimsonCurve,
      crimsonTotalLen,
      uCrimson,
      timeSec,
      crimsonRoar,
      1.0 - coilBlend * 0.82,
      coilBlend,
    );
    const headW = whiteLoong.updateAlongCurve(
      whiteCurve,
      whiteTotalLen,
      uWhite,
      timeSec + 1.7,
      whiteRoar,
      1.0,
      0.0,
    );

    // 璀璨龙珠轨迹：Act I 悬浮于潜龙渊与孤峰之间流光吐纳；飞行期始终领航于双龙龙吻前方 10m 处引诱双龙争珠！
    const chaseBlend = smooth01((phase - 15.5) / 5.5) * (1 - smooth01((phase - 83.5) / 5.0));
    crimsonCurve.getPointAt((uCrimson + 0.016) % 1, tmpPearlA);
    whiteCurve.getPointAt((uWhite + 0.018) % 1, tmpPearlB);
    tmpPearlA.lerp(tmpPearlB, 0.45);
    tmpPoolIdle.set(
      poolX + Math.sin(phase * TAU / 15) * 12,
      36 + Math.sin(phase * TAU / 9) * 6,
      poolZ - 38 + Math.cos(phase * TAU / 15) * 10,
    );
    pearlGroup.position.lerpVectors(tmpPoolIdle, tmpPearlA, chaseBlend);
    pearlGroup.visible = pearlGroup.position.y > -2.5;
    pearlMistRibbonMat.uniforms.uTime.value = timeSec;
    pearlRingA.rotation.z = timeSec * 1.4;
    pearlRingA.rotation.x = timeSec * 0.9;
    pearlRingB.rotation.y = -timeSec * 1.2;
    const pearlPulse = 14.5 + Math.sin(timeSec * 6.5) * 2.4;
    pearlHalo.scale.set(pearlPulse, pearlPulse, 1);

    // 雷云闪电脉冲（Act II 18~31s 密集裂空电闪，Act III 偶发雷光）
    let flash = 0;
    if (phase >= 17.5 && phase <= 31.5) {
      const f1 = Math.exp(-Math.pow((phase - 19.2) / 0.28, 2));
      const f2 = Math.exp(-Math.pow((phase - 23.6) / 0.24, 2));
      const f3 = Math.exp(-Math.pow((phase - 28.4) / 0.30, 2));
      flash = Math.max(f1, f2, f3);
    } else if (phase > 42 && phase < 50) {
      flash = Math.exp(-Math.pow((phase - 46.0) / 0.25, 2)) * 0.85;
    }
    stormCloudMat.emissiveIntensity = 0.22 + flash * 2.4;
    for (let i = 0; i < lightningBolts.length; i++) {
      const b = lightningBolts[i];
      const active = flash > 0.12 && ((Math.floor(phase * 9) + i) % 2 === 0);
      b.visible = active;
      if (active) b.material.opacity = flash;
    }

    // 潜龙渊巨浪水冠与三环扩散震波涟漪（俯冲入水 & 双龙破水双高潮触发！）
    const dtDive = phase - diveTriggerPhase;
    const dtErupt = phase - eruptTriggerPhase;
    let splashAge = -1;
    let splashPower = 1.0;
    if (dtDive >= -0.4 && dtDive <= 5.2) {
      splashAge = Math.max(0, dtDive + 0.4);
      splashPower = 1.0;
    } else if (dtErupt >= -0.5 && dtErupt <= 5.8) {
      splashAge = Math.max(0, dtErupt + 0.5);
      splashPower = 1.28; // 双龙冲天破水巨浪更壮阔！
    }

    if (splashAge >= 0) {
      const crownLife = Math.min(1, splashAge / 2.6);
      const crownAlpha = Math.sin(crownLife * Math.PI) * (splashAge < 2.6 ? 0.88 : 0);
      splashCrownMesh.visible = crownAlpha > 0.02;
      if (splashCrownMesh.visible) {
        const sXZ = (0.55 + crownLife * 1.45) * splashPower;
        const sY = (0.35 + Math.sin(crownLife * Math.PI * 0.85) * 1.55) * splashPower;
        splashCrownMesh.scale.set(sXZ, sY, sXZ);
        splashCrownMesh.rotation.y = timeSec * 0.9;
        splashCrownMat.opacity = crownAlpha;
      }
      for (let r = 0; r < shockRings.length; r++) {
        const rAge = splashAge - r * 0.55;
        const ring = shockRings[r];
        if (rAge > 0 && rAge < 4.6) {
          const prog = rAge / 4.6;
          const radius = (6.0 + prog * 54.0) * splashPower;
          ring.visible = true;
          ring.scale.set(radius, 1, radius);
          ring.material.opacity = (1 - prog) * (1 - prog) * 0.78;
        } else {
          ring.visible = false;
        }
      }
    } else {
      splashCrownMesh.visible = false;
      for (const ring of shockRings) ring.visible = false;
    }

    // 漫谷飞舞红枫落叶旋流更新
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < LEAF_COUNT; i++) {
      const s = leafSeeds[i];
      const ang = s.ang0 + timeSec * s.swirlSpeed;
      const y = 118 - ((s.y0 + timeSec * s.fallSpeed) % 116);
      const flutter = Math.sin(timeSec * 2.4 + s.phase) * 4.5;
      lp.setXYZ(
        i,
        cx + Math.cos(ang) * (s.rad + flutter),
        y,
        cz + Math.sin(ang) * (s.rad * 0.82 + flutter),
      );
    }
    lp.needsUpdate = true;

    return { headC, headW };
  }

  // 初始化 t=0 姿态（赤龙盘踞擎天孤峰，零未初始化顶点）
  applyChoreography(0);

  function update(dt, worldTime = null, viewerPosition = null) {
    if (Number.isFinite(dt) && dt > 0) {
      elapsed += dt;
    } else if (dt === 0 && worldTime === null) {
      return;
    }
    // 若玩家距丹枫赤龙谷超过 2800m，降频跳过高频骨骼变形以节省 CPU，一旦靠近立即丝滑满帧驱动
    if (viewerPosition) {
      const dx = viewerPosition.x - cx;
      const dz = viewerPosition.z - cz;
      if (dx * dx + dz * dz > 2800 * 2800 && elapsed > 0.05) return;
    }
    applyChoreography(elapsed);
  }

  function setShowTime(seconds) {
    elapsed = Math.max(0, Number(seconds) || 0);
    return applyChoreography(elapsed);
  }

  return {
    root,
    staticGroup,
    dynamicExclusions,
    placedSites,
    crimsonLoong,
    whiteLoong,
    pearlGroup,
    splashGroup,
    stormGroup,
    diveTriggerPhase,
    eruptTriggerPhase,
    update,
    setShowTime,
    getState: () => ({
      elapsed,
      phase: ((elapsed % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION,
      act: currentAct,
      crimsonHead: crimsonLoong.headGroup.position.toArray(),
      whiteHead: whiteLoong.headGroup.position.toArray(),
      pearl: pearlGroup.position.toArray(),
    }),
  };
}
