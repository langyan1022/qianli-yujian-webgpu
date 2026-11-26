import * as THREE from 'three/webgpu';
import { getGlobalWindState } from './wind-field.js';
import { getWaveSlopeTexture } from './river.js';
import { createBianliangWaterTSLMaterial } from './tsl/water-node.js';
import { createBianliangSkyDome } from './tsl/sky-node.js';
import { createBianliangFoliageTSLMaterial, createLotusBobTSLMaterial } from './tsl/terrain-foliage-node.js';

// ============================================================================
// 京都汴梁 3A 写实视觉强化套件：
// 1. 瑞利散射物理感天空穹顶 + 日月辉光 + 星空 + 42 朵宋画水墨流云
// 2. 动态 GLSL 菲涅尔河水着色器（多频波纹漂移、天光反射、波光粼粼高光、水岸深浅渐变）
// 3. 高精程序化微纹理地形/青石御街贴图 + 丝绸布纹法线微凹凸
// 4. 镂空透光叶簇（Alpha-Cutout）写实垂柳、古槐苍松与千年银杏树建模（彻底告别圆球/圆锥树！）
// 5. 莲荷双御沟、龙德瑶池、金明池与琼林苑 900+ 翠绿荷叶与粉白盛绽荷花群落！
// ============================================================================

function makeSeamlessNoiseTexture(size, fillPixel) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      fillPixel(x, y, size, data, idx);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const hash2 = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

// 平滑无缝周期值噪声，用于地形草土、青石板与丝绸微纹理
function tileableNoise(u, v, period) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return (a + (b - a) * sx) + ((c - a) + (a - b - c + d) * sx) * sy;
}

function tileableFbm(u, v, basePeriod = 8) {
  return (
    0.50 * tileableNoise(u, v, basePeriod)
    + 0.30 * tileableNoise(u, v, basePeriod * 2)
    + 0.14 * tileableNoise(u, v, basePeriod * 4)
    + 0.06 * tileableNoise(u, v, basePeriod * 8)
  );
}

// ---------------------------------------------------------------------------
// 1. 地形微纹理（草丛/泥土/山岩肌理）、御街青石砖缝贴图与人物丝绸布纹贴图
// ---------------------------------------------------------------------------
let cachedTerrainTextures = null;

export function getRealisticSurfaceTextures() {
  if (cachedTerrainTextures) return cachedTerrainTextures;

  // (a) 地形自然草土/砂砾微纹理（与地形 vertexColors 相乘，瞬间消除塑料平滑感！）
  const terrainMap = makeSeamlessNoiseTexture(256, (x, y, sz, data, idx) => {
    const u = x / sz, v = y / sz;
    const fbm = tileableFbm(u, v, 6);
    const fine = tileableNoise(u, v, 32);
    const tuft = Math.pow(tileableNoise(u * 1.0, v * 1.0, 24), 2.2);
    const luma = 0.80 + fbm * 0.24 + (fine - 0.5) * 0.14 - tuft * 0.12;
    data[idx] = Math.min(255, Math.max(0, Math.round(luma * 246)));
    data[idx + 1] = Math.min(255, Math.max(0, Math.round(luma * 252)));
    data[idx + 2] = Math.min(255, Math.max(0, Math.round(luma * 238)));
    data[idx + 3] = 255;
  });
  terrainMap.colorSpace = THREE.SRGBColorSpace;
  terrainMap.repeat.set(140, 140);

  const terrainBump = makeSeamlessNoiseTexture(256, (x, y, sz, data, idx) => {
    const u = x / sz, v = y / sz;
    const h = 0.45 * tileableFbm(u, v, 8) + 0.55 * tileableNoise(u, v, 32);
    const b = Math.min(255, Math.max(0, Math.round(h * 255)));
    data[idx] = b; data[idx + 1] = b; data[idx + 2] = b; data[idx + 3] = 255;
  });
  terrainBump.repeat.set(140, 140);

  // (b) 宋代青石御街条石铺装贴图（错缝青石板 + 细微青苔砂缝 + 凹凸高程）
  const flagstoneMap = makeSeamlessNoiseTexture(256, (x, y, sz, data, idx) => {
    const u = x / sz, v = y / sz;
    const rows = 8, cols = 4;
    const ry = v * rows;
    const rowIdx = Math.floor(ry);
    const fy = ry - rowIdx;
    const rx = u * cols + (rowIdx % 2) * 0.5;
    const colIdx = Math.floor(rx);
    const fx = rx - colIdx;

    const joint = (fx < 0.045 || fx > 0.955 || fy < 0.07 || fy > 0.93) ? 1 : 0;
    const stoneTone = 0.84 + hash2(colIdx % cols, rowIdx % rows) * 0.18;
    const grain = tileableFbm(u, v, 12);
    const base = joint ? 0.54 + grain * 0.14 : stoneTone * (0.86 + grain * 0.22);
    data[idx] = Math.min(255, Math.round(base * 224));
    data[idx + 1] = Math.min(255, Math.round(base * 220));
    data[idx + 2] = Math.min(255, Math.round(base * 206));
    data[idx + 3] = 255;
  });
  flagstoneMap.colorSpace = THREE.SRGBColorSpace;
  flagstoneMap.repeat.set(1, 1);

  const flagstoneBump = makeSeamlessNoiseTexture(256, (x, y, sz, data, idx) => {
    const u = x / sz, v = y / sz;
    const rows = 8, cols = 4;
    const ry = v * rows, rowIdx = Math.floor(ry), fy = ry - rowIdx;
    const rx = u * cols + (rowIdx % 2) * 0.5, fx = rx - Math.floor(rx);
    const joint = (fx < 0.045 || fx > 0.955 || fy < 0.07 || fy > 0.93) ? 1 : 0;
    const h = joint ? 0.18 : 0.72 + tileableFbm(u, v, 16) * 0.28;
    const b = Math.min(255, Math.round(h * 255));
    data[idx] = b; data[idx + 1] = b; data[idx + 2] = b; data[idx + 3] = 255;
  });
  flagstoneBump.repeat.set(1, 1);

  // (c) 宋代绸缎/麻布织纹微凹凸贴图（赋予人物衣袍真实织物光影质感）
  const silkBump = makeSeamlessNoiseTexture(128, (x, y, sz, data, idx) => {
    const weave = 0.5 + 0.22 * Math.sin(x * 1.57) * Math.cos(y * 1.57) + 0.18 * (tileableNoise(x / sz, y / sz, 16) - 0.5);
    const b = Math.min(255, Math.max(0, Math.round(weave * 255)));
    data[idx] = b; data[idx + 1] = b; data[idx + 2] = b; data[idx + 3] = 255;
  });
  silkBump.repeat.set(6, 6);

  cachedTerrainTextures = { terrainMap, terrainBump, flagstoneMap, flagstoneBump, silkBump };
  return cachedTerrainTextures;
}

// ---------------------------------------------------------------------------
// 2. 原生 WebGPU + TSL 写实河水着色器（2D-FFT 涟漪 + 实时镜面倒影 + 菲涅尔波光！）
// ---------------------------------------------------------------------------
export function createRealisticSongWaterMaterial({
  polygonOffset = true,
  usePlanarReflection = false,
  reflectionScale = 0.45,
} = {}) {
  return createBianliangWaterTSLMaterial({
    polygonOffset,
    usePlanarReflection,
    reflectionScale,
    waveTexture: getWaveSlopeTexture(256, 11),
  });
}

// ---------------------------------------------------------------------------
// 3. 大气物理感天空穹顶（晨曦/晴翠/正阳/落霞/繁星夜市月华）+ 42 朵宋画水墨流云
// ---------------------------------------------------------------------------
function makeSoftCloudTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 2 - 1;
      const v = (y / size) * 2 - 1;
      const r = Math.hypot(u * 0.85, v * 1.28);
      const n = tileableFbm(x / size, y / size, 4);
      const density = Math.max(0, 1.0 - r * 1.08 + (n - 0.5) * 0.52);
      const alpha = Math.pow(Math.min(1, density), 1.65);
      const shade = 236 + Math.round(n * 19);
      const idx = (y * size + x) * 4;
      data[idx] = shade;
      data[idx + 1] = shade;
      data[idx + 2] = Math.min(255, shade + 4);
      data[idx + 3] = Math.round(alpha * 220);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBianliangSkySystem(scene) {
  const { mesh: skyDome, material: skyMat, uniforms: skyUniforms } = createBianliangSkyDome({ radius: 420 });
  scene.add(skyDome);

  // 42 朵宋画水墨流云（高空缓慢漂移，随落霞/夜市自动变色）
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'bianliang-drifting-clouds';
  scene.add(cloudGroup);

  const cloudTex = makeSoftCloudTexture();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    color: 0xfbf8f2,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const clouds = [];
  let s = 88421;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const cloudPlaneGeo = new THREE.PlaneGeometry(1, 1);
  cloudPlaneGeo.rotateX(Math.PI * 0.5);

  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(cloudPlaneGeo, cloudMat);
    const x = (rand() - 0.5) * 4600;
    const z = (rand() - 0.5) * 4600;
    const y = 390 + rand() * 240;
    const w = 240 + rand() * 380;
    const d = 110 + rand() * 170;
    m.position.set(x, y, z);
    m.scale.set(w, 1, d);
    m.rotation.y = rand() * Math.PI;
    cloudGroup.add(m);
    clouds.push({ mesh: m, speed: 3.5 + rand() * 4.5 });
  }

  return {
    dome: skyDome,
    material: skyMat,
    cloudGroup,
    applyPreset({ skyTop, skyHorizon, sunColor, sunPos, night, cloudTint, cloudOpacity }) {
      skyUniforms.uTopColor.value.setHex(skyTop);
      skyUniforms.uHorizonColor.value.setHex(skyHorizon);
      skyUniforms.uGroundColor.value.setHex(skyHorizon).multiplyScalar(0.75);
      skyUniforms.uSunColor.value.setHex(sunColor);
      skyUniforms.uSunDir.value.set(...sunPos).normalize();
      skyUniforms.uNightFactor.value = night;
      cloudMat.color.setHex(cloudTint ?? 0xfbf8f2);
      cloudMat.opacity = cloudOpacity ?? 0.50;
    },
    update(dt, time, camPos) {
      skyUniforms.uTime.value = time;
      if (camPos) skyDome.position.set(camPos.x, Math.min(camPos.y * 0.5, 420), camPos.z);
      const wind = getGlobalWindState();
      const windMul = 0.55 + wind.strength * 3.8;
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.mesh.position.x += c.speed * windMul * wind.dirX * dt;
        c.mesh.position.z += c.speed * windMul * wind.dirZ * dt;
        if (c.mesh.position.x > 2500) c.mesh.position.x = -2500;
        if (c.mesh.position.x < -2500) c.mesh.position.x = 2500;
        if (c.mesh.position.z > 2500) c.mesh.position.z = -2500;
        if (c.mesh.position.z < -2500) c.mesh.position.z = 2500;
      }
    },
  };
}

// ---------------------------------------------------------------------------
// 4. 镂空透光叶簇（Alpha-Cutout）写实宋画树冠贴图与垂柳/古槐/银杏树原型！
// ---------------------------------------------------------------------------
let cachedFoliageMats = null;

function makeAlphaLeafClusterTexture(kind = 'broadleaf') {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  let seed = kind === 'willow' ? 319 : (kind === 'ginkgo' ? 733 : 541);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 清空透明底
  const setPx = (px, py, r, g, b, a) => {
    if (px < 0 || px >= size || py < 0 || py >= size) return;
    const idx = (py * size + px) * 4;
    if (a > data[idx + 3]) {
      data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = a;
    }
  };

  if (kind === 'willow') {
    // 汴河写实垂柳叶帘：拱形自然弧顶 + 纤细疏朗垂落柳丝与细长嫩绿柳叶（四周留足透光空气，绝不呈方框！）
    for (let strand = 0; strand < 14; strand++) {
      const frac = strand / 13;
      const dxNorm = (frac - 0.5) * 2.0; // -1..1
      const archDrop = dxNorm * dxNorm * 24;
      const sx = size * (0.14 + frac * 0.72) + (rand() - 0.5) * 4;
      const topY = 8 + archDrop + rand() * 8;
      const botY = size - 8 - dxNorm * dxNorm * 30 - rand() * 26;
      const sway = (rand() - 0.5) * 10;
      for (let y = topY; y < botY; y += 1.35) {
        const t = (y - topY) / Math.max(1, botY - topY);
        const cx = sx + Math.sin(t * 2.4) * sway + dxNorm * t * 6;
        // 纤细垂枝
        setPx(Math.round(cx), Math.round(y), 78, 108, 56, 225);
        // 两侧羽状嫩绿柳叶（上部浓密，下部渐疏渐细如轻纱！）
        const stepMod = t > 0.65 ? 4 : 3;
        if (Math.floor(y) % stepMod === 0) {
          const leafLen = Math.max(3, Math.round((1.0 - t * 0.45) * 7.0));
          for (const side of [-1, 1]) {
            for (let k = 0; k < leafLen; k++) {
              const lx = Math.round(cx + side * (1 + k * 0.68));
              const ly = Math.round(y + k * 1.25);
              const shade = 0.74 + (1.0 - t) * 0.24 + rand() * 0.24;
              const r = Math.min(255, Math.round(78 * shade));
              const g = Math.min(255, Math.round(136 * shade));
              const b = Math.min(255, Math.round(62 * shade));
              setPx(lx, ly, r, g, b, 255);
              if (k < leafLen - 1) setPx(lx + side, ly, Math.min(255, r + 14), Math.min(255, g + 18), Math.min(255, b + 8), 240);
            }
          }
        }
      }
    }
    // 顶部枝节处缀点小叶簇，衔接枝干自然丰盈
    for (let i = 0; i < 48; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * 26;
      const cx = size * 0.5 + Math.cos(ang) * rad * 1.35;
      const cy = 22 + Math.sin(ang) * rad * 0.55;
      const shade = 0.76 + rand() * 0.34;
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          if (dx * dx * 0.6 + dy * dy <= 9) {
            setPx(Math.round(cx + dx), Math.round(cy + dy), Math.round(74 * shade), Math.round(132 * shade), Math.round(60 * shade), 255);
          }
        }
      }
    }
  } else {
    // 古槐 / 苍松 / 千年金杏：自然团簇叶片（内密外疏 + 柔和圆形边界，绝不露方形贴图边缘！）
    const isGold = kind === 'ginkgo';
    const leafCount = isGold ? 150 : 175;
    for (let i = 0; i < leafCount; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.pow(rand(), 0.72) * (size * 0.37);
      const cx = size * 0.5 + Math.cos(ang) * rad;
      const cy = size * 0.5 + Math.sin(ang) * rad;
      const edgeFade = 1.0 - (rad / (size * 0.42)) * 0.32;
      const lr = (3.8 + rand() * 4.2) * edgeFade;
      const aspect = isGold ? 0.85 : 0.60;
      const rot = rand() * Math.PI;
      const cR = Math.cos(rot), sR = Math.sin(rot);
      const light = 0.70 + (1.0 - cy / size) * 0.34 + (rand() - 0.5) * 0.16;
      const rr = Math.min(255, Math.round((isGold ? 234 : 62) * light));
      const gg = Math.min(255, Math.round((isGold ? 182 : 118) * light));
      const bb = Math.min(255, Math.round((isGold ? 44 : 66) * light));

      for (let dy = -Math.ceil(lr); dy <= Math.ceil(lr); dy++) {
        for (let dx = -Math.ceil(lr); dx <= Math.ceil(lr); dx++) {
          const rx = dx * cR - dy * sR;
          const ry = (dx * sR + dy * cR) / aspect;
          if (rx * rx + ry * ry <= lr * lr) {
            setPx(Math.round(cx + dx), Math.round(cy + dy), rr, gg, bb, 255);
          }
        }
      }
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function getRealisticFoliageMaterials() {
  if (cachedFoliageMats) return cachedFoliageMats;
  const broadleafTex = makeAlphaLeafClusterTexture('broadleaf');
  const willowTex = makeAlphaLeafClusterTexture('willow');
  const ginkgoTex = makeAlphaLeafClusterTexture('ginkgo');

  cachedFoliageMats = {
    broadleaf: createBianliangFoliageTSLMaterial(broadleafTex, 0.42, 0.84, 0.85),
    willow: createBianliangFoliageTSLMaterial(willowTex, 0.36, 0.82, 1.85),
    ginkgo: createBianliangFoliageTSLMaterial(ginkgoTex, 0.42, 0.78, 0.92),
  };
  return cachedFoliageMats;
}

// 写实 3A 透光树冠建造器（多枝干 + 球面法线叶簇卡，柔和体积受光、绝无黑面方盒！）
export function buildRealisticSongTreeGroup({ kind = 'broadleaf', scale = 1.0, barkMat }) {
  const fm = getRealisticFoliageMaterials();
  const g = new THREE.Group();
  const addLimb = (a, b, r0, r1) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const diff = vb.clone().sub(va);
    const len = diff.length();
    if (len < 0.05) return;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 6), barkMat);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    g.add(m);
  };

  // AAA 球面蓬松法线：将叶片卡片顶点的法线重设为自树冠中心向外、向上发散，消除硬折面与背光黑片！
  const addFoliageCard = (w, h, pos, rot, mat, crownCenter) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const m4 = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
      new THREE.Vector3(1, 1, 1),
    );
    geo.applyMatrix4(m4);
    const pAttr = geo.attributes.position;
    const nAttr = geo.attributes.normal;
    const v = new THREE.Vector3();
    for (let i = 0; i < pAttr.count; i++) {
      v.fromBufferAttribute(pAttr, i).sub(crownCenter);
      v.y += 1.45 * scale;
      if (v.lengthSq() < 1e-4) v.set(0, 1, 0);
      else v.normalize();
      nAttr.setXYZ(i, v.x, v.y, v.z);
    }
    nAttr.needsUpdate = true;
    g.add(new THREE.Mesh(geo, mat));
  };

  // 树根外扩板根（赋予古树稳扎大地的虬结生命力，告别直插地面的光杆木棍！）
  const addRootFlare = (cx, cz, rBase) => {
    for (let ri = 0; ri < 4; ri++) {
      const a = (ri / 4) * Math.PI * 2 + 0.35;
      addLimb(
        [cx + Math.cos(a) * rBase * 1.45, -0.06 * scale, cz + Math.sin(a) * rBase * 1.45],
        [cx + Math.cos(a) * rBase * 0.35, 0.72 * scale, cz + Math.sin(a) * rBase * 0.35],
        rBase * 0.46,
        rBase * 0.24,
      );
    }
  };

  if (kind === 'willow') {
    // 汴河斜探垂柳：板根曲干分叉 + 蓬松拱伞形顶冠 + 轻盈垂落柳丝裙摆（彻底告别绿筒/黑顶！）
    const crownCenter = new THREE.Vector3(0.32 * scale, 4.4 * scale, 0.12 * scale);
    addRootFlare(0, 0, 0.36 * scale);
    addLimb([0, 0, 0], [0.35 * scale, 2.3 * scale, 0.14 * scale], 0.36 * scale, 0.22 * scale);
    addLimb([0.35 * scale, 2.2 * scale, 0.14 * scale], [1.65 * scale, 4.2 * scale, 0.65 * scale], 0.18 * scale, 0.08 * scale);
    addLimb([0.32 * scale, 2.3 * scale, 0.12 * scale], [-1.42 * scale, 4.4 * scale, 0.48 * scale], 0.17 * scale, 0.08 * scale);
    addLimb([0.30 * scale, 2.4 * scale, 0.10 * scale], [0.22 * scale, 4.9 * scale, -1.48 * scale], 0.17 * scale, 0.08 * scale);
    addLimb([0.35 * scale, 2.4 * scale, 0.15 * scale], [0.18 * scale, 4.6 * scale, 1.52 * scale], 0.16 * scale, 0.08 * scale);

    // 外圈错落高低的轻盈垂挂柳丝帘（高度/半径交错呈自然拱伞曲线！）
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + (i % 2) * 0.14;
      const rad = (1.55 + (i % 3) * 0.32) * scale;
      const dropH = (3.4 + (i % 2) * 0.65) * scale;
      const cy = (3.65 + (i % 3) * 0.35) * scale;
      addFoliageCard(
        2.55 * scale,
        dropH,
        [0.32 * scale + Math.cos(ang) * rad, cy, 0.12 * scale + Math.sin(ang) * rad],
        [0.14, ang + Math.PI * 0.5, (i % 2 === 0 ? 0.08 : -0.08)],
        fm.willow,
        crownCenter,
      );
    }
    // 顶部柔和拱形枝冠叶簇（球面法线受天光润泽！）
    const topCards = [
      [0.32, 5.55, 0.12, 3.6, 3.2, 0.32, 0.2, 0.1],
      [0.32, 5.65, 0.12, 3.5, 3.1, 0.30, 1.8, -0.1],
      [1.25, 4.95, 0.55, 2.9, 2.7, 0.45, 0.9, 0.15],
      [-0.78, 5.05, -0.35, 3.0, 2.7, 0.42, 2.3, -0.15],
      [0.25, 6.15, 0.10, 2.8, 2.6, 1.15, 0.5, 0.0],
    ];
    for (const [cx, cy, cz, cw, ch, rx, ry, rz] of topCards) {
      addFoliageCard(cw * scale, ch * scale, [cx * scale, cy * scale, cz * scale], [rx, ry, rz], fm.broadleaf, crownCenter);
    }
    return g;
  }

  // 古槐 / 苍松 / 千年金杏：虬结板根 + 自然分叉主干 + 球面透光团簇叶卡
  const leafMat = kind === 'ginkgo' ? fm.ginkgo : fm.broadleaf;
  const crownCenter = new THREE.Vector3(0.08 * scale, 4.55 * scale, 0.0);
  addRootFlare(0, 0, 0.36 * scale);
  addLimb([0, 0, 0], [0.15 * scale, 2.6 * scale, -0.08 * scale], 0.36 * scale, 0.24 * scale);
  addLimb([0.14 * scale, 2.4 * scale, -0.06 * scale], [1.45 * scale, 4.4 * scale, 0.65 * scale], 0.19 * scale, 0.08 * scale);
  addLimb([0.12 * scale, 2.5 * scale, -0.08 * scale], [-1.38 * scale, 4.6 * scale, -0.45 * scale], 0.18 * scale, 0.08 * scale);
  addLimb([0.14 * scale, 2.7 * scale, -0.04 * scale], [-0.25 * scale, 5.1 * scale, 1.32 * scale], 0.17 * scale, 0.08 * scale);
  addLimb([0.15 * scale, 2.6 * scale, -0.08 * scale], [0.45 * scale, 4.8 * scale, -1.25 * scale], 0.16 * scale, 0.08 * scale);

  const cardSpecs = [
    [0.0, 5.4, 0.0, 3.5, 0.25, 0.1, 0.1],
    [0.0, 5.5, 0.0, 3.4, 0.25, 1.65, -0.1],
    [1.45, 4.45, 0.65, 3.0, 0.4, 0.6, 0.2],
    [1.45, 4.55, 0.65, 2.9, 0.4, 2.1, -0.2],
    [-1.4, 4.65, -0.45, 3.1, 0.38, -0.5, 0.15],
    [-1.4, 4.75, -0.45, 2.9, 0.38, 1.1, -0.15],
    [-0.25, 5.05, 1.35, 2.9, 0.42, 0.2, 0.2],
    [0.45, 4.85, -1.25, 2.9, 0.42, 1.3, -0.2],
    [0.95, 3.9, -0.85, 2.6, 0.52, 0.8, 0.1],
    [-0.95, 4.0, 0.95, 2.6, 0.52, 2.2, -0.1],
    [0.0, 6.25, 0.0, 2.8, 1.15, 0.4, 0.0],
    [0.0, 5.0, 0.0, 3.6, 1.35, 0.9, 0.0],
  ];
  for (const [cx, cy, cz, sz, rx, ry, rz] of cardSpecs) {
    addFoliageCard(sz * scale, sz * scale, [cx * scale, cy * scale, cz * scale], [rx, ry, rz], leafMat, crownCenter);
  }
  return g;
}

// ---------------------------------------------------------------------------
// 5. 《东京梦华录》莲荷双御沟、龙德瑶池、金明池与琼林苑 900+ 翠荷粉莲群落！
// ---------------------------------------------------------------------------
export function createImperialLotusDrifts({ parent, groundAt, ditchSpans = null, ditchBridges = null, lakeZones = null }) {
  const lotusGroup = new THREE.Group();
  lotusGroup.name = 'bianliang-lotus-drifts';
  parent.add(lotusGroup);

  const padPositions = [];
  const bloomPositions = [];
  let s = 55109;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // (a) 十里御街全线贯通「莲荷双御沟」(x = ±11.2m，水面 y=2.96，自宣德门经州桥、朱雀门、龙津桥、南薰门直达护龙河！)
  const useDitchBridges = ditchBridges ?? [
    [185, 13.5], [412, 12.5], [520, 12.5], [740, 11.5], [1140, 11.5], [1520, 12.0],
  ];
  const useDitchSpans = ditchSpans ?? [[156, 430], [490, 836], [884, 1512]];
  for (const [z0, z1] of useDitchSpans) {
    for (let z = z0; z <= z1; z += 4.2) {
      if (useDitchBridges.some(([bz, bh]) => Math.abs(z - bz) < bh)) continue;
      for (const sx of [-1, 1]) {
        const px = sx * (11.2 + (rand() - 0.5) * 2.2);
        const pz = z + (rand() - 0.5) * 2.2;
        padPositions.push([px, 2.985, pz, 0.48 + rand() * 0.34, rand() * Math.PI * 2]);
        if (rand() > 0.54) {
          bloomPositions.push([px + (rand() - 0.5) * 0.3, 3.07, pz + (rand() - 0.5) * 0.3, 0.32 + rand() * 0.16, rand() > 0.35 ? 0xf29ab0 : 0xfbf4ec]);
        }
      }
    }
  }

  // (b) 大内后苑瑶池、延福宫明池、艮岳三池、开宝寺铁塔碧波湾、自然曲岸金明池与琼林苑荷塘
  const useLakeZones = lakeZones ?? [
    { cx: -165, cz: -468, rx: 92, rz: 30, count: 185, y: 0.06 },
    { cx: -230, cz: -648, rx: 74, rz: 50, count: 185, y: 0.06 },
    { cx: 265, cz: -692, rx: 38, rz: 20, count: 90, y: 0.06 },
    { cx: 268, cz: -596, rx: 48, rz: 34, count: 135, y: 0.06 },
    { cx: 268, cz: -474, rx: 50, rz: 26, count: 120, y: 0.06 },
    { cx: 755, cz: -1040, rx: 60, rz: 64, count: 165, y: 0.06 },
    { cx: -1710, cz: 385, rx: 140, rz: 88, count: 240, y: 0.06 },
    { cx: -1690, cz: 700, rx: 112, rz: 100, count: 180, y: 0.06 },
  ];
  // (c) 皇城内金水河与城内三条清韵小河流点缀碧荷红莲！
  for (let x = -205; x <= 178; x += 6.5) {
    if (Math.abs(x) < 10 || Math.abs(x + 150) < 10 || Math.abs(x - 150) < 10) continue;
    padPositions.push([x, 3.71, 112 + (rand() - 0.5) * 4.5, 0.52 + rand() * 0.28, rand() * Math.PI * 2]);
    if (rand() > 0.55) bloomPositions.push([x, 3.79, 112 + (rand() - 0.5) * 4.0, 0.34 + rand() * 0.14, rand() > 0.4 ? 0xf29ab0 : 0xfbf4ec]);
  }
  for (let z = -48; z <= 496; z += 7.5) {
    if (Math.abs(z - 185) < 15 || Math.abs(z - 412) < 15) continue;
    padPositions.push([530 + (rand() - 0.5) * 7.2, 2.97, z, 0.56 + rand() * 0.30, rand() * Math.PI * 2]);
    if (rand() > 0.62) bloomPositions.push([530 + (rand() - 0.5) * 6.5, 3.05, z, 0.35 + rand() * 0.15, 0xf29ab0]);
  }
  for (const lz of useLakeZones) {
    for (let i = 0; i < lz.count; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 0.38 + Math.sqrt(rand()) * 0.58;
      const px = lz.cx + Math.cos(ang) * lz.rx * rad;
      const pz = lz.cz + Math.sin(ang) * lz.rz * rad;
      if (groundAt(px, pz) > -0.25) continue;
      padPositions.push([px, lz.y, pz, 0.72 + rand() * 0.55, rand() * Math.PI * 2]);
      if (rand() > 0.58) {
        bloomPositions.push([px + (rand() - 0.5) * 0.4, lz.y + 0.12, pz + (rand() - 0.5) * 0.4, 0.42 + rand() * 0.22, rand() > 0.35 ? 0xf29ab0 : 0xfbf4ec]);
      }
    }
  }

  // 荷叶（带经典小缺口的蜡质青翠圆叶，原生 TSL 随风浪起伏摇曳！）
  const padGeo = new THREE.CircleGeometry(1.0, 11, 0.22, Math.PI * 2 - 0.44);
  padGeo.rotateX(-Math.PI * 0.5);
  const padMat = createLotusBobTSLMaterial({ color: 0x3b7a48, roughness: 0.62, side: THREE.DoubleSide, bobScale: 1.0 });
  const padInst = new THREE.InstancedMesh(padGeo, padMat, padPositions.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < padPositions.length; i++) {
    const [x, y, z, sc, ry] = padPositions[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    padInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHSL(0.35 + (i % 7) * 0.012, 0.46, 0.30 + (i % 5) * 0.03);
    padInst.setColorAt(i, cTmp);
  }
  padInst.instanceMatrix.needsUpdate = true;
  if (padInst.instanceColor) padInst.instanceColor.needsUpdate = true;
  lotusGroup.add(padInst);

  // 盛绽粉白荷花（多层莲瓣造型，随荷塘波纹轻轻摇摆！）
  const bloomGeo = new THREE.DodecahedronGeometry(0.62, 0);
  bloomGeo.scale(1.0, 0.72, 1.0);
  const bloomMat = createLotusBobTSLMaterial({ color: 0xffffff, roughness: 0.55, side: THREE.FrontSide, bobScale: 1.35 });
  const bloomInst = new THREE.InstancedMesh(bloomGeo, bloomMat, bloomPositions.length);
  for (let i = 0; i < bloomPositions.length; i++) {
    const [x, y, z, sc, hex] = bloomPositions[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    bloomInst.setMatrixAt(i, dummy.matrix);
    cTmp.setHex(hex);
    bloomInst.setColorAt(i, cTmp);
  }
  bloomInst.instanceMatrix.needsUpdate = true;
  if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
  lotusGroup.add(bloomInst);

  return { group: lotusGroup, padCount: padPositions.length, bloomCount: bloomPositions.length };
}
